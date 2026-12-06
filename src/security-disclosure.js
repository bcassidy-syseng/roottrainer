// RFC 9116 publication is contingent on an explicitly verified, monitored
// contact and a fixed review expiry. Never invent a contact or roll expiry
// forward automatically. Only allow a single mailbox or this repository's
// private reporting endpoint, never arbitrary redirect URLs.
const CANONICAL='https://roottrainer.app/.well-known/security.txt';
const PRIVATE_REPORT='https://github.com/bcassidy-syseng/roottrainer/security/advisories/new';
const DAY=86400000;
export function disclosureContact(env,now=Date.now()){
  const contact=env.ROOTTRAINER_SECURITY_CONTACT;
  const expires=env.ROOTTRAINER_SECURITY_EXPIRES;
  if(env.ROOTTRAINER_SECURITY_CONTACT_VERIFIED!=='1'||typeof contact!=='string'||typeof expires!=='string')return null;
  if(contact!==PRIVATE_REPORT&&!/^mailto:[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$/.test(contact))return null;
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(expires))return null;
  const time=Date.parse(expires);
  if(!Number.isFinite(time)||new Date(time).toISOString().replace('.000','')!==expires||time<=now||time>now+365*DAY)return null;
  return {contact,expires};
}
export function securityResponse(request,env,now=Date.now()){
  const headers={'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Strict-Transport-Security':'max-age=31536000; includeSubDomains'};
  if(request.method!=='GET'&&request.method!=='HEAD')return new Response('Method not allowed.\n',{status:405,headers:{...headers,Allow:'GET, HEAD'}});
  const config=disclosureContact(env,now);
  if(!config)return new Response(request.method==='HEAD'?null:'Security reporting contact is not currently configured or verified. See https://roottrainer.app/security.html for reporting guidance.\n',{status:503,headers});
  const body=['Contact: '+config.contact,'Expires: '+config.expires,'Canonical: '+CANONICAL,'Policy: https://roottrainer.app/security.html','Preferred-Languages: en',''].join('\n');
  return new Response(request.method==='HEAD'?null:body,{status:200,headers});
}
