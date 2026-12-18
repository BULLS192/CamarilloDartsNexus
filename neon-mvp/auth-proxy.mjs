// Narrow same-origin email/password proxy to the configured Neon Auth service.
// No credential persistence, arbitrary upstream paths, redirects, or cookie forwarding from other apps.
const routes=new Map([['sign-in/email','POST'],['sign-up/email','POST'],['email-otp/send-verification-otp','POST'],['email-otp/verify-email','POST'],['get-session','GET'],['token','GET'],['sign-out','POST'],['email-otp/request-password-reset','POST'],['email-otp/reset-password','POST']]);
const cookieName=/^(?:__Secure-|__Host-)?neon-auth\.[A-Za-z0-9_.-]+$/;
const fail=(status,message)=>Object.assign(Error(message),{status});
export function authRoute(path,method){return routes.get(path)===method;}
export function authCookies(header=''){return String(header).split(';').map(s=>s.trim()).filter(s=>cookieName.test(s.split('=')[0])).join('; ');}
export function firstPartyCookie(cookie){
 const [pair,...attrs]=cookie.split(';').map(s=>s.trim());
 if(!cookieName.test(pair.split('=')[0]))return null;
 // Host-only, secure, HTTP-only, scoped to NEXUS. Preserve expiry/deletion.
 return [pair,...attrs.filter(s=>!/^(?:domain|path|samesite|partitioned|secure|httponly)(?:=|$)/i.test(s)),'Path=/','Secure','HttpOnly','SameSite=Lax'].join('; ');
}
export async function proxyAuth(req,res,{baseUrl,publicOrigin,fetcher=fetch}){
 const incoming=new URL(req.url,publicOrigin),path=incoming.pathname.slice('/api/auth/'.length);
 if(!authRoute(path,req.method))throw fail(404,'Unknown authentication endpoint');
 if(req.headers.host!==new URL(publicOrigin).host)throw fail(403,'Use the NEXUS website for authentication');
 if(req.headers.origin&&req.headers.origin!==publicOrigin||req.headers['sec-fetch-site']==='cross-site')throw fail(403,'Invalid authentication origin');
 if(req.method==='POST'&&req.headers.origin!==publicOrigin)throw fail(403,'Authentication requires same-origin requests');
 const headers={accept:'application/json',origin:publicOrigin};
 const cookie=authCookies(req.headers.cookie);if(cookie)headers.cookie=cookie;
 let payload;
 if(req.method==='POST'){
  const chunks=[];let n=0;for await(const chunk of req){n+=chunk.length;if(n>65536)throw fail(413,'Authentication request too large');chunks.push(chunk)}
  if(n){if(!String(req.headers['content-type']||'').startsWith('application/json'))throw fail(415,'JSON required');headers['content-type']='application/json';payload=Buffer.concat(chunks);}
 }
 const target=new URL(baseUrl.replace(/\/$/,'')+'/'+path);
 // No arbitrary redirects, no query passthrough.
 let upstream;try{upstream=await fetcher(target,{method:req.method,headers,body:payload,redirect:'manual',signal:AbortSignal.timeout(15000)})}catch{throw fail(502,'Authentication service unavailable. Try again.')}
 if(upstream.status>=300&&upstream.status<400)throw fail(502,'Unexpected authentication redirect');
 const cookies=upstream.headers.getSetCookie().map(firstPartyCookie).filter(Boolean);
 if(cookies.length)res.setHeader('Set-Cookie',cookies);
 res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json; charset=utf-8');
 res.writeHead(upstream.status);res.end(Buffer.from(await upstream.arrayBuffer()));
}
