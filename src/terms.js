// No approved Terms exist yet. Activation requires an independently reviewed
// source change containing immutable versioned text; no dashboard toggle,
// client input or draft document can activate it.
export const TERMS_REGISTRY=Object.freeze({active:null,documents:Object.freeze({})});
const VERSION=/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const DIGEST=/^[a-f0-9]{64}$/;
export function currentTerms(registry=TERMS_REGISTRY){
 if(registry.active===null)return null;
 const version=registry.active,doc=Object.hasOwn(registry.documents,version)?registry.documents[version]:null;
 if(!VERSION.test(version)||!doc||!DIGEST.test(doc.digest)||typeof doc.text!=='string'||!doc.text.trim()||!/^\d{4}-\d{2}-\d{2}$/.test(doc.effective))throw Error('Invalid approved Terms registry');
 return {version,digest:doc.digest,effective:doc.effective,url:'/api/legal/terms/document?version='+encodeURIComponent(version)};
}
export function termsDocument(registry,version){
 if(typeof version!=='string'||!VERSION.test(version)||!Object.hasOwn(registry.documents,version))return null;
 return registry.documents[version];
}
export function validAcceptance(policy,input){
 return !!policy&&input?.agreed===true&&input.version===policy.version&&input.digest===policy.digest;
}
export function receiptMatches(policy,receipt){
 return !!policy&&receipt?.version===policy.version&&receipt.digest===policy.digest&&Number.isSafeInteger(receipt.acceptedAt)&&receipt.acceptedAt>=0;
}
export function termsStatus(policy,receipt){
 return policy?{...policy,required:!receiptMatches(policy,receipt)}:null;
}
export function acceptanceReceipt(policy,prior,now){
 return receiptMatches(policy,prior)?prior:{version:policy.version,digest:policy.digest,acceptedAt:now};
}
const rights=new Set(['GET /api/auth/me','GET /api/auth/privacy/export','POST /api/auth/terms/accept','POST /api/auth/delete','POST /api/auth/logout-all','POST /api/auth/recovery','GET /api/auth/passkeys','POST /api/auth/passkey/register/options','POST /api/auth/passkey/register','POST /api/auth/passkey/remove','POST /api/auth/link']);
export const termsAllows=(status,path,method)=>!status?.required||rights.has(method+' '+path);
