(function(){
var h=document.documentElement,b=document.getElementById('lang');
function set(l){h.lang=l;h.dir=l==='ar'?'rtl':'ltr'}
b.onclick=function(){var l=h.lang==='ar'?'en':'ar';set(l);try{localStorage.setItem('nx-lang',l)}catch(e){}};
var f=document.getElementById('f');
if(f){f.addEventListener('submit',function(ev){
ev.preventDefault();
var v=function(i){return document.getElementById(i).value.trim()};
if(!v('n')){document.getElementById('n').focus();return}
var ar=h.lang==='ar';
var subj=ar?'طلب عرض Nexora':'Nexora demo request';
var body=(ar?'الاسم: ':'Name: ')+v('n')+'\n'+(ar?'الشركة: ':'Company: ')+v('c')+'\n'+(ar?'الهاتف: ':'Phone: ')+v('p')+'\n'+(ar?'عدد الموظفين: ':'Employees: ')+v('e')+'\n\n'+v('m');
document.getElementById('out').value=subj+'\n\n'+body;
document.getElementById('box').hidden=false;
location.href='mailto:sales@nexorahcm.com?subject='+encodeURIComponent(subj)+'&body='+encodeURIComponent(body);
});
document.getElementById('cp').onclick=function(){var o=document.getElementById('out');o.select();try{navigator.clipboard.writeText(o.value)}catch(e){document.execCommand&&document.execCommand('copy')}};
}
})();
