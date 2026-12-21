(function(){
var h=document.documentElement,b=document.getElementById('lang');
function set(l){h.lang=l;h.dir=l==='ar'?'rtl':'ltr'}
b.onclick=function(){var l=h.lang==='ar'?'en':'ar';set(l);try{localStorage.setItem('nx-lang',l)}catch(e){}};
var f=document.getElementById('f');
if(f){
var t0=Date.now();
function msg(ar,en){return h.lang==='ar'?ar:en}
function fail(text){var e=document.getElementById('fe');e.textContent=text;e.hidden=false}
f.addEventListener('submit',function(ev){
ev.preventDefault();
var v=function(i){return document.getElementById(i).value.trim()};
document.getElementById('fe').hidden=true;
if(!v('n')){document.getElementById('n').focus();return fail(msg('اكتب اسمك من فضلك.','Please enter your name.'))}
if(!v('p')&&!v('ml')){document.getElementById('p').focus();return fail(msg('اكتب رقم الهاتف أو البريد الإلكتروني لنتواصل معك.','Please enter a phone number or an email so we can reach you.'))}
if(v('ml')&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('ml'))){document.getElementById('ml').focus();return fail(msg('البريد الإلكتروني غير صحيح.','The email address is not valid.'))}
var btn=document.getElementById('sb'),label=btn.textContent;
btn.disabled=true;btn.textContent=msg('جارٍ الإرسال...','Sending...');
var data={name:v('n'),company:v('c'),phone:v('p'),email:v('ml'),employees:v('e'),message:v('m'),lang:h.lang,hp:v('hp')};
var ctrl=window.AbortController?new AbortController():null,to=setTimeout(function(){ctrl&&ctrl.abort()},15000);
fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:ctrl?ctrl.signal:undefined})
.then(function(r){if(!r.ok)throw new Error('bad');return r.json()})
.then(function(){f.hidden=true;document.getElementById('done').hidden=false;document.getElementById('done').scrollIntoView({block:'center'})})
.catch(function(){
var ar=h.lang==='ar';
var subj=ar?'طلب عرض Nexora':'Nexora demo request';
var body=(ar?'الاسم: ':'Name: ')+data.name+'\n'+(ar?'الشركة: ':'Company: ')+data.company+'\n'+(ar?'الهاتف: ':'Phone: ')+data.phone+'\n'+(ar?'البريد: ':'Email: ')+data.email+'\n'+(ar?'عدد الموظفين: ':'Employees: ')+data.employees+'\n\n'+data.message;
document.getElementById('out').value=subj+'\n\n'+body;
document.getElementById('box').hidden=false;
btn.disabled=false;btn.textContent=label;
})
.then(function(){clearTimeout(to)});
});
document.getElementById('cp').onclick=function(){var o=document.getElementById('out');o.select();try{navigator.clipboard.writeText(o.value)}catch(e){document.execCommand&&document.execCommand('copy')}};
}

var sl=document.querySelector('.slider');
if(sl){
var slides=[].slice.call(sl.querySelectorAll('.slide')),dots=[].slice.call(sl.querySelectorAll('.dot')),cur=0,timer=null,D=6500;
var rm=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
sl.style.setProperty('--d',D+'ms');
function show(n){
cur=(n+slides.length)%slides.length;
slides.forEach(function(el,i){var on=i===cur;el.classList.toggle('on',on);el.setAttribute('aria-hidden',on?'false':'true');if(on){el.removeAttribute('inert')}else{el.setAttribute('inert','')}});
dots.forEach(function(d,i){d.classList.remove('on');if(i===cur){void d.offsetWidth;d.classList.add('on')}});
if(!rm)restart();
}
function restart(){clearTimeout(timer);if(sl.classList.contains('paused'))return;timer=setTimeout(function(){show(cur+1)},D)}
function pause(){sl.classList.add('paused');clearTimeout(timer)}
function resume(){sl.classList.remove('paused');if(!rm){show(cur)}}
sl.querySelector('.next').onclick=function(){show(cur+1)};
sl.querySelector('.prev').onclick=function(){show(cur-1)};
dots.forEach(function(d,i){d.onclick=function(){show(i)}});
sl.addEventListener('mouseenter',pause);sl.addEventListener('mouseleave',resume);
sl.addEventListener('focusin',pause);sl.addEventListener('focusout',resume);
document.addEventListener('visibilitychange',function(){document.hidden?pause():resume()});
var x0=null;
sl.addEventListener('touchstart',function(e){x0=e.touches[0].clientX;pause()},{passive:true});
sl.addEventListener('touchend',function(e){if(x0===null)return;var dx=e.changedTouches[0].clientX-x0;x0=null;if(Math.abs(dx)>40){var rtl=h.dir==='rtl';show(cur+((dx<0)!==rtl?1:-1))}setTimeout(resume,2500)},{passive:true});
sl.addEventListener('keydown',function(e){var rtl=h.dir==='rtl';if(e.key==='ArrowRight'){show(cur+(rtl?-1:1))}else if(e.key==='ArrowLeft'){show(cur+(rtl?1:-1))}});
show(0);
}
})();
