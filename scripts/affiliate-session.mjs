import target from './affiliate-target.cjs'
import {syntheticEmail} from './affiliate-email.mjs'

export function checkSession(key,token,id){
  if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Publishable key required')
  const decode=value=>JSON.parse(atob(value.replaceAll('-','+').replaceAll('_','/')))
  const [header,payload,signature,...extra]=token.split('.')
  const claims=decode(payload)
  if(!signature||extra.length||decode(header).alg!=='ES256'||claims.iss!==target.origin+'/auth/v1'||
    claims.aud!=='authenticated'||!claims.session_id||claims.sub!==id||!(claims.exp>Date.now()/1000))throw Error('Invalid staging session')
  // The target Auth server still verifies the signature and current user.
  return {email:syntheticEmail(id),session:claims.session_id}
}
