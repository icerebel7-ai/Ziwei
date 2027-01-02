import {useState} from 'react'
import {useLanguage} from '@/contexts/LanguageContext'
import {formatTranslation} from '@/i18n'
import {offerVersion} from '@/lib/checkoutTerms'
import Orders from '@/components/RefundOrders'
import CreditUsage from '@/components/CreditUsage'

const RECHARGE_PACKAGES=WF27_PLANS
const cost=WF27_COST

export default function Consumer({user,profile,refreshProfile}){
  const {t}=useLanguage()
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
    const first=demo.lots.find(lot=>lot.left>=cost)
    if(!first)return
    save({...demo,lots:demo.lots.map(lot=>lot===first?{...lot,left:lot.left-cost}:lot),
      usage:[...demo.usage,{id:first.id,after:balance-cost}]})
  }
  const order=window.wf27Order
  if(window.wf27Actor&&!order)return <p role="alert">{t('affiliate.actionFailedRetry')}</p>
  return <div className="space-y-4 break-words p-4">
    {order?<><output data-state={order.fulfillment} className="block break-all">{t(order.fulfillment==='fulfilled'?'affiliate.pilotTrace':'affiliate.pilotPending')} · {order.registered} · {order.code} · {order.payment} · {order.currency} {order.amount} · {order.credits}</output>
      {order.fulfillment==='pending'&&<><p>{t('affiliate.refundEligibility')}</p>
        <label><input type="checkbox" data-confirm-pilot checked={accepted===order.payment}
          onChange={e=>accept(e.target.checked?order.payment:null)}/>{t('affiliate.confirmPilot')}</label></>}
    </>:<section className="space-y-3">
      <p>{t('affiliate.localOnly')}</p>
      <p>{t('affiliate.demoSource')} · {demo?.source??source}</p>
      {!demo?<button onClick={()=>save({source,registered:new Date().toISOString(),lots:[],usage:[]})}>{t('affiliate.registerDemo')}</button>:<>
        <p>{demo.registered}</p>
        <p>{t('affiliate.refundEligibility')}</p>
        {RECHARGE_PACKAGES.map(pkg=><label key={pkg.id} className="block">
          <input type="checkbox" checked={accepted===offerVersion(pkg)} onChange={e=>accept(e.target.checked?offerVersion(pkg):null)}/>
          {pkg.id} · USD {pkg.price} · {formatTranslation(t('affiliate.confirmCreditPurchase'),pkg.credits)}
        </label>)}
        <button disabled={!selected} onClick={topUp}>{t('affiliate.topUpDemo')}</button>
        <p>{t('affiliate.demoBalance')} · {balance}</p>
        <button disabled={balance<cost} onClick={consume}>{formatTranslation(t('affiliate.useDemo'),cost)}</button>
        {demo.lots.map(lot=><p key={lot.id}>{lot.id} · {lot.offer} · {lot.left}</p>)}
        {demo.usage.map((row,i)=><p key={i}>{row.id} · −{cost} · {row.after}</p>)}
      </>}
    </section>}
    <p>{t('affiliate.balance')} · {profile.credits}</p>
    <Orders refreshProfile={refreshProfile}/>
    <CreditUsage userId={user.id}/>
  </div>
}
