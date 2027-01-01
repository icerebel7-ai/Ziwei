// REFUND_PG_BIN points to local initdb and pg_ctl. Never use a configured database.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'

export async function isolatedPostgres(bin) {
  const { Client } = createRequire(import.meta.url)('pg')
  const dir = mkdtempSync('/tmp/refund-')
  const data = dir+'/data'
  const run = (name,...args) => execFileSync(bin+'/'+name,['-D',data,...args],{env:{PATH:process.env.PATH,LC_ALL:'C'}})
  run('initdb','-U','postgres','-A','trust','-E','UTF8','--no-sync')
  run('pg_ctl','-l',dir+'/log','-o',`-F -c timezone=UTC -h '' -k ${dir} -p 54914`,'-w','start')
  function stop() {
    run('pg_ctl','-m','immediate','-w','stop')
    rmSync(dir,{recursive:true,force:true})
  }
  process.once('exit',stop)
  const connect = async (database='postgres') => {
    const client = new Client({host:dir,port:54914,database,user:'postgres',ssl:false})
    await client.connect()
    return client
  }
  const client = await connect()
  return {
    connect, exec:sql=>client.query(sql), query:(sql,args)=>client.query(sql,args),
    async close(){ await client.end(); process.off('exit',stop); stop() }
  }
}

export async function race(db,recent) {
  const second = await db.connect()
  try {
    for (const freezeFirst of [true,false]) {
      const sale = await recent()
      const spend = `select consume_credits('${sale.user}',10,'draw-${sale.id}')`
      const freeze = `select request_order_refund('${sale.id}')`
      await second.query(`set test.uid='${sale.user}'; set statement_timeout='8s'`)
      await db.exec(`set test.uid='${sale.user}'; begin; ${freezeFirst?freeze:spend}`)
      const loser = second.query(freezeFirst?spend:freeze).catch(e=>e)
      const deadline = Date.now()+4000
      while (!(await db.query('select pg_backend_pid()=any(pg_blocking_pids($1)) blocked',[second.processID])).rows[0].blocked) {
        assert.ok(Date.now()<deadline,'second transaction did not wait on the first')
      }
      console.log('A09 blocked',freezeFirst?'freeze':'spend',(await db.query('select pg_backend_pid() pid')).rows[0].pid,second.processID)
      await db.exec('commit')
      assert.match((await loser).message,freezeFirst?/Insufficient credits/:/Order ineligible/)
      assert.deepEqual((await db.query("select kind,balance_after from credit_ledger where user_id=$1 and delta<0",[sale.user])).rows,
        [{kind:freezeFirst?'freeze':'consume',balance_after:0}])
    }
    console.log('A09 both PostgreSQL lock orders passed')
  } finally { await second.end() }
}
