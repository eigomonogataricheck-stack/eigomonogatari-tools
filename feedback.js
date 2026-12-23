/* ご意見箱の送信 */
/* 意見箱: Googleフォームへ送信(no-cors POST) */
const FEEDBACK_CONFIG={type:'google-form',actionUrl:'https://docs.google.com/forms/d/e/1FAIpQLSe8S7JlE8p2nuYQtJi4upbEmENA6Ijav8Fa_irXoNUtkW-PxA/formResponse',nameEntry:'entry.415239513',bodyEntry:'entry.506777982'};
(()=>{
  function initFeedback(){
    const form=$('feedbackForm'),nameEl=$('feedbackName'),bodyEl=$('feedbackBody'),statusEl=$('feedbackStatus'),submitBtn=$('feedbackSubmit');
    if(!form||!bodyEl||!submitBtn||form.dataset.bound==='1')return;
    form.dataset.bound='1';
    const setStatus=(msg,kind='')=>{if(!statusEl)return;statusEl.textContent=msg;statusEl.dataset.kind=kind};
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const name=(nameEl?.value||'').trim(),body=bodyEl.value.trim();
      if(!body){setStatus('内容を入力してください。','error');bodyEl.focus();return}
      if(!FEEDBACK_CONFIG.actionUrl){setStatus('現在、意見箱の送信先が未設定です。','error');return}
      submitBtn.disabled=true;submitBtn.textContent='送信中...';setStatus('');
      try{
        if(FEEDBACK_CONFIG.type==='google-form'){
          const data=new URLSearchParams();
          if(FEEDBACK_CONFIG.nameEntry)data.append(FEEDBACK_CONFIG.nameEntry,name);
          if(FEEDBACK_CONFIG.bodyEntry)data.append(FEEDBACK_CONFIG.bodyEntry,body);
          await fetch(FEEDBACK_CONFIG.actionUrl,{method:'POST',mode:'no-cors',body:data});
        }else{
          const payload=FEEDBACK_CONFIG.type==='formsubmit'
            ?{name:name||'（未入力）',message:body,_subject:FEEDBACK_CONFIG.subject,_template:'table'}
            :{name,body};
          const res=await fetch(FEEDBACK_CONFIG.actionUrl,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload)});
          const json=await res.json().catch(()=>null);
          if(!res.ok||(json&&(json.success===false||json.success==='false')))throw new Error(json?.message||'HTTP '+res.status);
        }
        form.reset();
        setStatus('送信しました。ご意見ありがとうございます。','ok');
      }catch(err){
        console.error(err);
        setStatus('送信に失敗しました。時間をおいてもう一度お試しください。','error');
      }finally{
        submitBtn.disabled=false;submitBtn.textContent='送信する';
      }
    });
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initFeedback,{once:true});else initFeedback();
})();
