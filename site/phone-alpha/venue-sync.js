(() => {
 const bridge=window.ChiliVenue;if(!bridge)return;
 const key='chili-alpha-receipts';
 const read=()=>JSON.parse(localStorage.getItem(key)||'[]');
 function retry(){try{const receipt=read().find(r=>r.ended&&!r.synced);if(receipt)bridge.submit(JSON.stringify(receipt));}catch{}}
 window.phoneReceiptAccepted=id=>{try{const list=read(),entry=list.find(r=>r.id===id);if(entry){entry.synced=true;entry.verification='pending-staff';localStorage.setItem(key,JSON.stringify(list));setTimeout(retry,100);}}catch{}};
 addEventListener('online',retry);setInterval(retry,15000);retry();
})();
