import {useState} from 'react'
import {useLanguage} from '@/contexts/LanguageContext'
import {formatTranslation} from '@/i18n'
import {RECHARGE_PACKAGES} from '@/lib/utils'
import {offerVersion} from '@/lib/checkoutTerms'
import Orders from '@/components/RefundOrders'
import CreditUsage from '@/components/CreditUsage'

export default function Consumer({user,profile,refreshProfile}){
  const {language,t}=useLanguage()
  const key='wf27-demo/'+user.id
  const [demo,setDemo]=useState(()=>JSON.parse(sessionStorage.getItem(key)))
  const [accepted,accept]=useState(null)
  const selected=RECHARGE_PACKAGES.find(pkg=>offerVersion(pkg)===accepted)
  function save(next){
    sessionStorage.setItem(key,JSON.stringify(next))
    setDemo(next)
  }
  const source=window.wf27Ids[3]
  const balance=demo?.lots.reduce((sum,lot)=>sum+lot.left,0)??0
  function topUp(){
    if(!selected)return
    const lot={id:crypto.randomUUID(),offer:accepted,left:selected.credits}
    save({...demo,lots:[...demo.lots,lot]})
    accept(null)
  }
  function consume(){
    const first=demo.lots.find(lot=>lot.left>=10)
    if(!first)return
    save({...demo,lots:demo.lots.map(lot=>lot===first?{...lot,left:lot.left-10}:lot),
      usage:[...demo.usage,{id:first.id,after:balance-10}]})
  }
  return <div className="space-y-4 break-words p-4">
    <section className="space-y-3">
      <p>{t('affiliate.localOnly')}</p>
      <p>{t('affiliate.demoSource')} · {demo?.source??source}</p>
      {!demo?<button onClick={()=>save({source,registered:new Date().toISOString(),lots:[],usage:[]})}>{t('affiliate.registerDemo')}</button>:<>
        <p>{demo.registered}</p>
        <p>{t('affiliate.refundEligibility')}</p>
        {RECHARGE_PACKAGES.map(pkg=><label key={pkg.id} className="block">
          <input type="checkbox" checked={accepted===offerVersion(pkg)} onChange={e=>accept(e.target.checked?offerVersion(pkg):null)}/>
          {pkg.label[language]} · USD {pkg.price} · {formatTranslation(t('affiliate.confirmCreditPurchase'),pkg.credits)}
        </label>)}
        <button disabled={!selected} onClick={topUp}>{t('affiliate.topUpDemo')}</button>
        <p>{t('affiliate.demoBalance')} · {balance}</p>
        <button disabled={balance<10} onClick={consume}>{t('affiliate.useDemo')}</button>
        {demo.lots.map(lot=><p key={lot.id}>{lot.id} · {lot.offer} · {lot.left}</p>)}
        {demo.usage.map((row,i)=><p key={i}>{row.id} · −10 · {row.after}</p>)}
      </>}
    </section>
    <p>{t('affiliate.balance')} · {profile.credits}</p>
    <Orders refreshProfile={refreshProfile}/>
    <CreditUsage userId={user.id}/>
  </div>
}
