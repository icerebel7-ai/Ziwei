import assert from 'node:assert/strict'

function checkDeployment(p,d) {
  assert.ok(['preview','all_except_custom_domains','all'].includes(d.projectSettings?.ssoProtection?.deploymentType))
  assert.equal(d.id,p.deployment)
  assert.equal(d.teamId,p.team)
  assert.equal(d.projectId,p.project)
  assert.equal(d.target,null)
  assert.equal(d.readyState,'READY')
  assert.equal(d.meta.githubCommitSha,p.sha)
  assert.equal('https://'+d.url,p.preview)
}

export function checkPreview(p,d,status) {
  checkDeployment(p,d)
  assert.equal(status,401)
}

export async function verify(p,s) {
  async function get(url,token) {
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000),headers:{authorization:'Bearer '+token}})
    assert.equal(r.status,200)
    return r.json()
  }
  const d=await get('https://api.vercel.com/v13/deployments/'+p.deployment+'?teamId='+p.team,s.vercel)
  const project=await get('https://api.vercel.com/v9/projects/'+p.project+'?teamId='+p.team,s.vercel)
  assert.equal(project.id,p.project)
  assert.equal(project.accountId,p.team)
  d.projectSettings=project
  checkDeployment(p,d)
  const response=await fetch(p.preview,{redirect:'manual',signal:AbortSignal.timeout(15000)})
  checkPreview(p,d,response.status)
  assert.equal(response.headers.get('server')?.toLowerCase(),'vercel')
  const functions=await get('https://api.supabase.com/v1/projects/nxugldclbeeuhkwoyewg/functions',s.management)
  for (const [slug,version] of Object.entries(p.edge)) {
    const matches=functions.filter(f=>f.slug===slug)
    assert.equal(matches.length,1)
    assert.equal(matches[0].status,'ACTIVE')
    assert.equal(matches[0].version,version)
  }
}
