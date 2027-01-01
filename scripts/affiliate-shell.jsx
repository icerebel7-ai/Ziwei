import {createRoot} from 'react-dom/client'
import {LanguageProvider,useLanguage} from '@/contexts/LanguageContext'
import Orders from '@/components/RefundOrders'
import Support from '@/components/admin/SupportRefund'
import Finance from '@/components/admin/AffiliatesTab'
import Partner from '@/app/partner/page'
import Rehearsal from '@/components/admin/AffiliateRehearsal'
import {supabase} from '@/api/client'

function Workspace(){
  const {language,setLanguage}=useLanguage()
  const {user,isAdmin}=window.wf27User
  return <><button onClick={()=>setLanguage(language==='zh'?'en':'zh')}>中文 / English</button>
    <button onClick={async()=>{await supabase.auth.signOut({scope:'local'});location.reload()}}>退出 / Sign out</button>
    <Orders refreshProfile={async()=>{await supabase.auth.getUser()}}/>
    {isAdmin?<><Support/><Finance/><Rehearsal userId={user.id}/></>:<Partner/>}</>
}
document.addEventListener('click',e=>{if(e.target.closest('a[href^="mailto:"]')) e.preventDefault()},true)
async function start(){
  const {data:{user}}=await supabase.auth.getUser()
  if(!user){
    const form=document.createElement('form')
    form.innerHTML='<select></select><input type=password required autocomplete=off><button>Sign in</button>'
    for(const id of window.wf27Ids) form.querySelector('select').add(new Option(id,id))
    form.onsubmit=async e=>{
      e.preventDefault()
      const password=form.querySelector('input').value
      form.querySelector('input').value=''
      const {error}=await supabase.auth.signInWithPassword({email:'wf27-'+form.querySelector('select').value+'@example.invalid',password})
      if(!error) location.reload()
    }
    document.querySelector('main').replaceChildren(form)
    return
  }
  if(!window.wf27Ids.includes(user.id) || user.email!=='wf27-'+user.id+'@example.invalid') return
  const {data}=await supabase.from('profiles').select('role').eq('id',user.id).single()
  window.wf27User={user,loading:false,isAdmin:data?.role==='admin'}
  createRoot(document.querySelector('main')).render(<LanguageProvider><Workspace/></LanguageProvider>)
}
if(window.wf27Anon) start()
