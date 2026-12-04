const TTL=30*24*60*60*1000;
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const hash=async s=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))));
export async function sameKey(a,b){if(typeof a!=='string'||typeof b!=='string'||!a||!b)return false;const [x,y]=await Promise.all([hash(a),hash(b)]);let d=0;for(let i=0;i<x.length;i++)d|=x.charCodeAt(i)^y.charCodeAt(i);return d===0;}
export const readCookie=req=>((req.headers.get('Cookie')||'').match(/(?:^|;\s*)__Host-roottrainer=([a-f0-9]{64})(?:;|$)/)||[])[1]||'';
export const sessionCookie=token=>'__Host-roottrainer='+token+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=2592000';
export const expiredCookie=()=> '__Host-roottrainer=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0';
const bad=(error,status=403)=>({ok:false,error,status});
export class Accounts {
  constructor(storage,env,{now=()=>Date.now()}={}){this.storage=storage;this.env=env;this.now=now;}
  async handle(path,b){
    if(path==='/auth/session')return this.session(b.token);
    if(path==='/auth/logout'){if(/^[a-f0-9]{64}$/.test(b.token||''))await this.storage.delete('session:'+await hash(b.token));return {ok:true};}
    if(!['/auth/join','/auth/recover'].includes(path))return bad('Not found',404);
    const key='limit:'+await hash(String(b.ip||'unknown').slice(0,128));
    const now=this.now();
    // Serialize concurrent attempts through storage transaction.
    const permitted=await this.storage.transaction(async tx=>{const previous=await tx.get(key);const n=previous&&previous.until>now?previous:{count:0,until:now+600000};if(n.count>=10)return false;await tx.put(key,{...n,count:n.count+1});return true;});
    if(!permitted)return bad('Too many attempts. Try again later.',429);
    if(path==='/auth/recover'){
      if(!/^[a-f0-9]{64}$/.test(b.recovery||''))return bad('Invalid recovery code.');
      const player=await this.storage.get('recovery:'+await hash(b.recovery));
      if(!player)return bad('Invalid recovery code.');
      return this.issue(player);
    }
    const name=typeof b.name==='string'?b.name.trim():'';
    if(!name||name.length>32||/[\u0000-\u001f\u007f]/.test(name))return bad('Enter a name of 1–32 characters.',400);
    if(typeof b.invite!=='string'||b.invite.length>256)return bad('Invalid invite.');
    let invites;try{invites=JSON.parse(this.env.ROOTTRAINER_INVITES||'{}');}catch{return bad('Invitations not configured.',503);}
    let team='';
    for(const [k,v] of Object.entries(invites||{}))if(/^[a-z0-9-]{1,40}$/.test(k)&&typeof v==='string'&&v.length>=16&&await sameKey(b.invite,v))team=k;
    if(!team)return bad('Invalid invite.');
    const id='1'+BigInt('0x'+hex(crypto.getRandomValues(new Uint8Array(8)))).toString().padStart(19,'0').slice(-19);
    const player={id,name,team};
    const recovery=random();
    await this.storage.put('recovery:'+await hash(recovery),player);
    return {...await this.issue(player),recovery};
  }
  async issue(player){const token=random();await this.storage.put('session:'+await hash(token),{...player,expires:this.now()+TTL});return {ok:true,token,name:player.name,team:player.team};}
  async session(token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))return {ok:false};const key='session:'+await hash(token),p=await this.storage.get(key);if(!p||p.expires<=this.now()){if(p)await this.storage.delete(key);return {ok:false};}return {ok:true,id:p.id,name:p.name,team:p.team};}
}
