import {checkSession} from './affiliate-session.mjs'
import {useState} from 'react'
import {getPilotProfile} from '@/api/affiliate'
import {syntheticEmail} from './affiliate-email.mjs'
import {createRoot} from 'react-dom/client'
import {LanguageProvider,useLanguage} from '@/contexts/LanguageContext'
import Consumer from './affiliate-consumer.jsx'
import Support from '@/components/admin/SupportRefund'
import Finance from '@/components/admin/AffiliatesTab'
import Partner from '@/app/partner/page'
import Rehearsal from '@/components/admin/AffiliateRehearsal'
import {supabase} from '@/api/client'

function Workspace({user,profile,failed}){
  const {language,setLanguage,t}=useLanguage()
  const [error,setError]=useState(failed)
  const [current,setCurrent]=useState(profile)
  async function refreshProfile(){
    const result=await getPilotProfile(user.id)
    if(result.error)setError(true)
    else setCurrent(result.data)
  }
  async function login(event){
    event.preventDefault()
    const form=event.currentTarget
    const access_token=form.access.value,id=form.account.value
    form.reset()
    try{
      const {email,session}=checkSession(window.wf27Publishable,access_token,id)
      if((window.wf27Actor&&id!==window.wf27Actor)||session!==window.wf27Sessions[window.wf27Ids.indexOf(id)])throw Error()
      const {data:{user}}=await supabase.auth.getUser(access_token)
      if(user?.id!==id||user.email!==email)throw Error()
      const {error}=await supabase.auth.setSession({access_token,refresh_token:'disabled'})
      if(error)throw error
      location.reload()
    }catch{setError(true)}
  }
  return <><button onClick={()=>setLanguage(language==='zh'?'en':'zh')}>{t('affiliate.pilotSwitch')}</button>
    {error&&<p role="alert">{t('affiliate.actionFailedRetry')}</p>}
    {!user?<form onSubmit={login}>
      <select name="account" className="max-w-full">{window.wf27Ids.filter(id=>!window.wf27Actor||id===window.wf27Actor).map(id=><option key={id}>{id}</option>)}</select>
      <input type="password" name="access" placeholder={t('affiliate.accessToken')} required autoComplete="off"/>
      <button>{t('affiliate.pilotLogin')}</button>
    </form>:<>
      <button onClick={async()=>{await supabase.auth.signOut({scope:'local'});location.reload()}}>{t('affiliate.pilotLogout')}</button>
      {!error&&current&&(window.wf27User.isAdmin?<>{user.id===window.wf27Ids[4]?<Support/>:<Rehearsal userId={user.id}/>}<Finance/></>:
        user.id===window.wf27Ids[3]?<Partner/>:<Consumer user={user} profile={current} refreshProfile={refreshProfile}/>)}
    </>}
  </>
}
document.addEventListener('click',e=>{if(e.target.closest('a[href^="mailto:"]')) e.preventDefault()},true)
async function start(){
  const {data:{session}}=await supabase.auth.getSession()
  if(session){
    try{
      const id=window.wf27Actor||session.user.id
      const checked=checkSession(window.wf27Publishable,session.access_token,id)
      if(checked.session!==window.wf27Sessions[window.wf27Ids.indexOf(id)]||id!==session.user.id)throw Error()
    }catch{sessionStorage.clear();location.reload();return}
  }
  const {data:{user}}=await supabase.auth.getUser()
  const index=user?window.wf27Ids.indexOf(user.id):-1
  const valid=index>=0&&user.id===session?.user.id&&user.email===syntheticEmail(user.id)
  const {data:profile,error}=valid?await getPilotProfile(user.id):{}
  const isAdmin=[0,1,4].includes(index)
  const failed=!!user&&(!valid||!!error||profile?.role!==(isAdmin?'admin':'user'))
  if(!failed&&user){
    if(index===2&&window.wf27Actor)window.wf27Order=await window.wf27ReadOrder()
    window.wf27User={user,loading:false,isAdmin}
    const stop=()=>{
      document.querySelector('main').replaceChildren()
      sessionStorage.clear()
      location.reload()
    }
    setTimeout(stop,Math.max(0,session.expires_at*1000-Date.now()))
    supabase.auth.onAuthStateChange((event,next)=>{
      if(!next||next.user.id!==user.id||next.access_token!==session.access_token)stop()
    })
  }
  createRoot(document.querySelector('main')).render(<LanguageProvider><Workspace user={user} profile={profile} failed={failed}/></LanguageProvider>)
}
if(window.wf27Publishable) start()
