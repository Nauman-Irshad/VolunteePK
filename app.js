import * as storage from './store.js';
import {icon,fields,symbol} from './icons.js?v=fields10';

const $ = id => document.getElementById(id);
const modal = $('modal');
const pages = ['explore','saved','tracker','detail'];
const emptyFilters = {level:'', time:'', kind:''};
let filters = {...emptyFilters};
let catalogue = [], applications = [], bookmarks = [];
let field = 'All', limit = 10, noticeTimeout;
const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gsb-personal-v1') : null;

// Every interpolated record or input is plain text, including imported backups.
function esc(value) {
  return String(value??'').replace(/[&<>"']/g,char=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  })[char]);
}
function option(value,label,selected) {
  return `<option value="${esc(value)}"${value===selected?' selected':''}>${esc(label)}</option>`;
}
function choices(options,current) {
  return options.map(x=>option(x,x,current)).join('');
}
function link(url,label,css='plain') {
  return `<a class="${css}" href="${esc(storage.safeLink(url))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
}
function actionButton(action,glyph,label,css='') {
  return `<button type="button" class="icon-button ${css}" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}">${icon(glyph,20)}</button>`;
}
function showToast(message) {
  clearTimeout(noticeTimeout);
  $('toast').textContent=message;
  $('toast').hidden=false;
  noticeTimeout=setTimeout(()=>{$('toast').hidden=true;},3300);
}
function statusMessage(text) {
  if (!modal.open) return showToast(text);
  $('dialogWarning').textContent=text;
  $('dialogWarning').hidden=false;
  $('dialogWarning').scrollIntoView({block:'nearest'});
}
function failure() {
  statusMessage('Could not save changes. Check browser storage and free space, then retry.');
}
function openDialog(title,body) {
  modal.innerHTML=`<div class="modal-head"><h2 id="dialogTitle" tabindex="-1">${esc(title)}</h2>
    ${actionButton('close','x','Close')}</div>${body}<p role="alert" id="dialogWarning" hidden class="warning"></p>`;
  if (!modal.open) modal.showModal();
  $('dialogTitle').focus({preventScroll:true});
  modal.scrollTop=0;
}
modal.addEventListener('click',event=>{
  if(event.target!==modal)return;
  const rect=modal.getBoundingClientRect();
  if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom) modal.close();
});
function confirmAction(title,question,button,fn) {
  openDialog(title,`<p>${esc(question)}</p><div class="dialog-footer">
    <button class="outline" data-action="close">Cancel</button><button id="confirm" class="primary danger">${esc(button)}</button></div>`);
  $('confirm').onclick=fn;
}
function none(glyph,title,text,action,label) {
  return `<article class="empty"><span class="symbol mint">${icon(glyph,28)}</span>
    <h2>${esc(title)}</h2><p>${esc(text)}</p>
    <button class="outline" data-action="${action}">${esc(label)}</button></article>`;
}
const isSaved = id => bookmarks.some(obj=>obj.id===id);
const currentPage = () => {
  const name=location.hash.slice(1);
  if(name.startsWith('opportunity/')) return 'detail';
  if(name==='roles') return 'explore';
  return pages.includes(name) ? name : 'explore';
};
const findProject = id => catalogue.find(obj=>obj.id===id);
const findApp = id => applications.find(obj=>obj.id===id);
const projectKey = id=>'role-'+id;
const projectForApp = app => app.id.startsWith('role-')?findProject(app.id.slice(5)):null;

function navigate() {
  if(modal.open) modal.close();
  const page=currentPage();
  for(const id of pages) $(id).hidden=page!==id;
  document.querySelectorAll('nav a,.saved-link').forEach(el=>{
    if(el.hash==='#'+page) el.setAttribute('aria-current','page');
    else el.removeAttribute('aria-current');
  });
  document.title=({explore:'Remote volunteering',saved:'Saved opportunities',tracker:'My applications',learn:'Student resources',detail:'Opportunity details'})[page]+' | VolunteePK';
  if(page==='detail') renderDetail();
  if(page==='tracker') renderTracker();
  if(page==='saved') renderSaved();
  window.scrollTo(0,0);
  if(location.hash==='#roles') $('results').scrollIntoView();
}

function bookmarkButton(role) {
  const active=isSaved(role.id);
  const text=(active?'Remove bookmark for ':'Save ')+role.title;
  return `<button type="button" class="icon-button bookmark" data-action="bookmark" data-id="${esc(role.id)}"
    title="${esc(text)}" aria-pressed="${active}" aria-label="${esc(text)}">${icon('bookmark',21)}</button>`;
}
function tags(role) {
  const colour=fields[role.area]?.[1] || 'mint';
  return `<div class="tags">${role.skills.map(name=>`<span class="tag ${colour}">${esc(name)}</span>`).join('')}
   ${role.kind==='Directory'?'<span class="tag neutral">Directory</span>':''}</div>`;
}
function facts(role) {
  return `<div class="facts"><span>${icon('globe',15)}Remote</span><span>${icon('clock',15)}${esc(role.time)}</span></div>`;
}
function card(role) {
  const tracked=findApp(projectKey(role.id));
  const id=esc(role.id);
  const title=esc(role.title);
  if(!role.skills) {
    return `<article class="card" data-id="${id}"><div class="card-head"><div><h3>${title}</h3><p>${esc(role.organisation)}</p></div></div>
    ${bookmarkButton(role)}<p class="summary">This opportunity is no longer in the directory. Check its original source for updates.</p>
    ${link(role.url,'Visit original source')}</article>`;
  }
  return `<article class="card" data-id="${id}">
    <div class="card-head">${brand(role)}
      <div><h3><button data-action="details">${title}</button></h3><p>${esc(role.organisation)}</p></div>
    </div>${bookmarkButton(role)}
    <p class="summary">${esc(role.summary)}</p>
    ${tags(role)}
    <div class="card-foot">${facts(role)}
      <button class="text-button" data-action="details" aria-label="View details for ${title}">${tracked?icon('check',16):''}View details</button>
    </div>
  </article>`;
}

function renderSaved() {
  $('savedCount').textContent=bookmarks.length;
  $('shortlist').innerHTML=bookmarks.length ? bookmarks.map(b=>card(findProject(b.id)||b)).join('') :
    none('bookmark','Start a shortlist','Use the bookmark on any project to save it for later.','explore','Explore opportunities');
}
const normalise = input => input.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9\u0600-\u06FF]+/g,' ').trim();
function matches(item,query) {
  if (!query.trim()) return true;
  const searchable=normalise([item.title,item.organisation,item.summary,item.keywords,item.skills?.join(' '),item.area,item.kind,item.notes,item.time,'remote'].join(' '));
  return normalise(query).split(' ').every(term=>term.length<=2?searchable.split(' ').includes(term):searchable.includes(term));
}
const logoDomains = new Map(Object.entries({
  "DataKind": "datakind.org",
  "TED Translators": "ted.com",
  "Humanitarian OpenStreetMap Team": "hotosm.org",
  "scikit-learn": "scikit-learn.org",
  "Cochrane Crowd": "cochrane.org",
  "Schoolhouse.world": "schoolhouse.world",
  "WordPress": "wordpress.org",
  "Mozilla Common Voice": "mozilla.org",
  "OpenMRS": "openmrs.org",
  "Galaxy Zoo · Zooniverse": "zooniverse.org",
  "Catchafire": "catchafire.org",
  "Smithsonian Institution": "si.edu",
  "pandas": "pandas.pydata.org",
  "iNaturalist": "inaturalist.org",
  "OWASP Foundation": "owasp.org",
  "LibriVox": "librivox.org",
  "KiCad": "kicad.org",
  "Distributed Proofreaders": "pgdp.net",
  "WordPress Polyglots": "wordpress.org",
  "GitHub": "github.com"
}));
let organisationLogos = {};
function brand(role) {
  const image=organisationLogos[role.organisation];
  return image
    ? `<span class="brand-art"><img src="${esc(image)}" alt="${esc(role.organisation)}" width="40" height="40"></span>`
    : `<span class="brand-art"><strong>${esc(role.organisation)}</strong></span>`;
}
function assignmentCard(role) {
  return `<article class="card assignment" data-id="${esc(role.id)}">
    <div class="assignment-banner">${brand(role)}<span class="mode-label">${esc(role.modality||'Remote')}</span></div>
    <div class="assignment-body"><h3><button data-action="details">${esc(role.title)}</button></h3>
    <p class="assignment-org">${esc(role.organisation)}</p>${(role.id.startsWith('oss-')||role.id.startsWith('gh-'))?'<p class="assignment-org">Open-source contribution · Unpaid</p>':role.id.startsWith('community-')?'<p class="assignment-org">'+esc(role.kind)+'</p>':''}
    <div class="compact-facts"><span>${icon('globe',13)} ${esc(role.location||'Online')}</span>
    <span>${icon('clock',13)} ${esc(role.time)}</span></div></div></article>`;
}
function renderCards() {
  const query=$('query').value;
  const seen=new Set();
  const rows=catalogue.filter(item=>{
    if (($('hostSelect')?.value && $('hostSelect').dataset.applied && item.organisation!==$('hostSelect').dataset.applied) ||
        (field!=='All' && item.area!==field) ||
        !Object.entries(filters).every(([key,value])=>!value||item[key]===value) || !matches(item,query)) return false;
    const key=item.url.split(/[?#]/)[0].split('/').filter(Boolean).join('/').toLowerCase();
    if(seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const sort=$('sort').value;
  if(sort!=='rank') rows.sort((a,b)=>a[sort].localeCompare(b[sort],'en'));
  const numActive=Object.values(filters).filter(Boolean).length;
  $('filterCount').hidden=!numActive;
  $('filterCount').textContent=numActive;
  $('filters').classList.toggle('active',Boolean(numActive));
  $('reset').hidden=!query&&!numActive&&field==='All';
  $('resultCount').textContent=rows.length===1?'1 opportunity':rows.length+' opportunities';
  const order=['Technology','Artificial Intelligence','Cybersecurity','Bioinformatics','UI/UX Design','Accessibility','Environmental Science','Finance','Data & AI','Networking','Research','Health & science','Engineering','Education','Environment','Business','Languages','Design'];
  const groups=new Map();
  for(const row of rows) {
    if(!groups.has(row.area)) groups.set(row.area,[]);
    groups.get(row.area).push(row);
  }
  const preview=field==='All'&&!query&&!numActive&&!$('hostSelect')?.dataset.applied;
  const areas=[...groups.keys()].sort((a,b)=>(order.indexOf(a)<0?999:order.indexOf(a))-(order.indexOf(b)<0?999:order.indexOf(b)));
  $('cards').innerHTML=rows.length?areas.map(area=>{
    const group=groups.get(area), shown=preview?group.slice(0,20):group;
    const label=area==='Technology'?'IT Volunteer':area;
    return `<div class="domain-heading"><h3>${esc(label)} <span>${group.length}</span></h3>${shown.length<group.length?`<button class="text-button" data-action="domain" data-domain="${esc(area)}">View all ${group.length}</button>`:''}</div>`+shown.map(assignmentCard).join('');
  }).join(''):(catalogue.length?none('search','No matching opportunities','Try a broader search or remove a filter.','reset','Clear search'):none('globe','Directory unavailable','Check your connection and try again.','reload','Reload directory'));
  for (const el of $('areas').children) el.setAttribute('aria-pressed',String(el.dataset.area===field));
}
function resetFilters() {
  $('query').value='';
  filters={...emptyFilters};
  field='All';
  if($('hostSelect')) { $('hostSelect').value=''; $('hostSelect').dataset.applied=''; }
  if($('areaSelect')) $('areaSelect').value='All';
  limit=10;
  $('areas').scrollLeft=0;
  renderCards();
}
function filterDialog() {
  const select=(name,label,first,options)=>`<label class="field">${label}<select name="${name}">${option('',first,filters[name])}${choices(options,filters[name])}</select></label>`;
  openDialog('Filter opportunities',`<form id="filterForm">
    ${select('level','Experience','Any experience',['Beginner','Some experience','Varies'])}
    <p class="filter-note">Experience levels are our suggestions. Each host sets its own requirements.</p>
    ${select('time','Time commitment','Any schedule',[...new Set(catalogue.map(p=>p.time))])}
    ${select('kind','Opportunity type','All types',['Project','Programme','Directory'])}
    <p class="filter-note">A directory lists multiple roles. A project or programme gives you a specific way to contribute.</p>
    <div class="dialog-footer"><button type="button" id="clearMore" class="text-button push">Reset filters</button>
    <button class="primary" type="submit">Apply filters</button></div></form>`);
  $('clearMore').onclick=()=>{for(const el of $('filterForm').querySelectorAll('select')) el.value='';};
  $('filterForm').onsubmit=event=>{
    event.preventDefault();
    filters=Object.fromEntries(new FormData(event.currentTarget));
    limit=10;
    renderCards();
    modal.close();
  };
}

function details(role) {
  if(role) location.hash='opportunity/'+encodeURIComponent(role.id);
}
const activityExamples={
  'Data & AI':['Review and prepare relevant data.','Contribute analysis or model experiments where requested.','Document results for the project team.'],
  'Technology':['Read the project contribution guidelines.','Work on a suitable technical task with maintainers.','Test and document changes before submitting them.'],
  'Education':['Review the project guidance and learning materials.','Contribute to the assigned educational or archival work.','Check your contribution before submitting it.'],
  'Health & science':['Read the project instructions and quality criteria.','Complete the assigned research or classification task.','Submit work for review using the host process.'],
  'Languages':['Review the language and formatting guidelines.','Translate or proofread the selected material.','Check accuracy before submitting.'],
  'Networking':['Review the organization’s community information.','Ask which volunteer activities are available.'],
  'Research':['Discuss the research scope with the host.','Contribute relevant research or documentation if accepted.'],
  'Engineering':['Review the project requirements.','Contribute technical work if the host approves.']
};
const smithsonianDetail={
  eligibility:['Anyone interested can begin transcribing. An account is not required to transcribe.','Sign in to review completed transcripts, track work and bookmark projects.'],
  duties:['Choose a collection and read its project-specific instructions.','Transcribe handwritten text and preserve the original wording.','Save partial work so others can continue, or submit a completed page for review.','Review other transcripts for accuracy when signed in.'],
  requirements:['Careful reading and attention to detail.','Ability to use a web browser and follow transcription guidelines.'],
  steps:['Read the Smithsonian How to Begin guide.','Choose a project and open an unfinished page.','Save or submit your transcription.'],
  links:[['How to begin','https://transcription.si.edu/instructions/begin'],['Transcription guide','https://transcription.si.edu/instructions/transcribe'],['Volunteer FAQ','https://transcription.si.edu/faqs']]
};
function detailList(items){return '<ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';}
function renderDetail() {
  let id='';
  try {id=decodeURIComponent(location.hash.slice('#opportunity/'.length));} catch {}
  const role=findProject(id);
  if(!role) {
    $('detailContent').innerHTML='<p>Opportunity unavailable.</p><a href="#explore">Back to opportunities</a>';
    return;
  }
  const detail=role.id==='smithsonian'?smithsonianDetail:null;
  const eligibility=detail?.eligibility||['Listed experience level: '+role.level+'.','Location: '+(role.location||'Online')+'. Confirm age, residency and other eligibility rules with the host.'];
  const duties=detail?.duties||activityExamples[role.area]||['Review the host’s instructions.','Discuss suitable tasks with the host before starting.'];
  $('detailContent').innerHTML=`<a class="plain" href="#roles">← Back to opportunities</a>
    <div class="detail-hero">${brand(role)}<div><p class="assignment-org">${esc(role.organisation)}</p>
    <h1>${esc(role.title)}</h1><span class="mode-label static">${esc(role.modality||'Remote')}</span></div></div>
    <div class="detail-facts">
      <div><strong>Work location</strong><p>${esc(role.location||'Online')}</p></div>
      <div><strong>Duration</strong><p>${esc(role.time)}</p></div>
      <div><strong>Opportunity type</strong><p>${esc(role.kind)}</p></div>
      <div><strong>Experience</strong><p>${esc(role.level)}</p></div>
      <div><strong>Area of expertise</strong><p>${esc(role.area)}</p></div>
    </div>
    <section class="detail-section"><h2>About the opportunity</h2><p>${esc(role.summary)}</p>${tags(role)}</section>
    <section class="detail-section"><h2>Eligibility</h2>${detailList(eligibility)}</section>
    <section class="detail-section"><h2>${detail?'Responsibilities':'Possible activities'}</h2>${detailList(duties)}</section>
    <section class="detail-section"><h2>Skills and requirements</h2>${detailList(detail?.requirements||[...role.skills,'Confirm any additional requirements with the host.'])}</section>
    <section class="detail-section"><h2>How to get started</h2>${detail?detailList(detail.steps):'<p>'+esc(role.firstStep)+'</p>'}</section>
    ${detail?'<section class="detail-section"><h2>Official guidance</h2>'+detail.links.map(([label,url])=>link(url,label)).join(' · ')+'</section>':''}
    <p class="note inset">Check eligibility and availability with the host. VolunteePK does not collect application fees.</p>
    <div class="dialog-footer">${link(role.url,'Visit host website','primary')}</div>`;
}

function repaint() {
  renderCards();
  renderSaved();
  renderTracker();
}
let refreshID=0;
async function refresh() {
  const id=++refreshID;
  const state=await storage.lists();
  if (id!==refreshID) return;
  ({applications,bookmarks}=state);
  repaint();
  if (modal.open) {
    const btn=modal.querySelector('.bookmark');
    if (btn) btn.outerHTML=bookmarkButton(findProject(btn.dataset.id));
  }
}
async function commit(work,message,close=true) {
  try {
    const result=await work;
    await refresh();
    channel?.postMessage('update');
    if(close) modal.close();
    if(!modal.open) showToast(typeof message==='function'?message(result):message);
    return true;
  } catch {
    failure();
    return false;
  }
}
async function toggleSave(button,id) {
  const candidate=findProject(id)||bookmarks.find(row=>row.id===id);
  if(!candidate)return;
  const adding=!isSaved(id);
  const area=modal.open?modal:$(currentPage());
  const index=[...area.querySelectorAll('.bookmark')].indexOf(button);
  button.disabled=true;
  await commit(storage.changeBookmark(candidate,adding),adding?'Saved to your shortlist':'Bookmark removed',false);
  const buttons=area.querySelectorAll('.bookmark');
  buttons[Math.min(index,buttons.length-1)]?.focus({preventScroll:true});
  button.disabled=false;
}
function record(row) {
  const project=projectForApp(row);
  const heading=esc(row.title);
  return `<article class="record" data-id="${esc(row.id)}">
    <div class="record-main">
      <div class="row-title">${symbol(project)}<div><h3>${heading}</h3>${row.organisation?`<p>${esc(row.organisation)}</p>`:''}</div></div>
      ${row.notes?`<p class="record-notes">${esc(row.notes)}</p>`:''}
      ${row.url ? `<div class="short-line">
      ${row.url?link(row.url,'Visit website'):''}</div>`:''}
    </div>
    <div class="row-actions">
      <select data-status="${esc(row.id)}" aria-label="Status for ${heading}">${choices(storage.statuses,row.status)}</select>
      ${actionButton('edit','pencil','Edit '+row.title)}
      ${actionButton('remove','trash','Delete '+row.title,'danger')}
    </div></article>`;
}
function renderTracker() {
  const status=$('appStatus').value;
  const q=$('appQuery').value;
  const shown=applications.filter(row=>(!status||status===row.status)&&matches(row,q));
  $('records').innerHTML=shown.length ? shown.map(record).join(''):
    applications.length?none('search','No matches','Clear your search and status filter to see all applications.','show-all','Show all applications'):
    none('folder','Your tracker is empty','Open a project and choose “Track application”, or add a role from elsewhere.','explore','Explore opportunities');
}
function clearTrackerFilter() {
  $('appQuery').value='';
  $('appStatus').value='';
  renderTracker();
}
function editor(app,project) {
  const item=app||project;
  const rowId=app?.id || (project ? projectKey(project.id) : 'custom-'+crypto.randomUUID());
  openDialog(app?'Edit application':'Track an application',`
    <form id="entryForm">
      <label class="field">Role or project<input name="title" required maxlength="160" value="${esc(item?.title)}" autocomplete="off" placeholder="e.g. Data Science Volunteer"></label>
      <label class="field">Organisation<input name="organisation" maxlength="140" value="${esc(item?.organisation)}" autocomplete="organization"></label>
      <div class="field-row">
        <label class="field">Status<select name="status">${choices(storage.statuses,app?.status||'Saved')}</select></label>
      </div>
      <label class="field">Website (optional)<input name="url" type="url" placeholder="https://" maxlength="2048" value="${esc(item?.url)}"></label>
      <label class="field">Notes (optional)<textarea name="notes" rows="3" maxlength="1500" placeholder="Next step, documents or follow-up">${esc(app?.notes)}</textarea></label>
      <p class="note">Saved in this browser only. This does not contact the organisation.</p>
      <div class="dialog-footer"><button type="button" class="outline" data-action="close">Cancel</button>
      <button class="primary" type="submit">${app?'Save changes':'Save application'}</button></div>
    </form>`);
  const form=$('entryForm');
  if(!item) form.elements.title.focus();
  form.onsubmit=async event=>{
    event.preventDefault();
    const values=Object.fromEntries(new FormData(form));
    if (!values.title.trim()) return statusMessage('Please enter a role or project name.');
    try {storage.safeLink(values.url.trim());}
    catch {return statusMessage('Use a full https:// website address, or leave it blank.');}
    if(!app && findApp(rowId)) return statusMessage('This role is already in your tracker. Close and reopen it to edit.');
    const save=form.querySelector('[type=submit]');
    save.disabled=true;
    try {
      const row=storage.application({...values,due:app?.due||'',id:rowId,updated:Date.now()});
      if(await commit(storage.saveApplication(row),app?'Changes saved':'Added to My applications')) clearTrackerFilter();
    } catch {statusMessage('Check the details, then try again.');}
    finally { save.disabled=false; }
  };
}
$('records').addEventListener('change',async event=>{
  const el=event.target;
  const item=findApp(el.dataset.status);
  if(!item) return;
  el.disabled=true;
  const done=await commit(storage.saveApplication({...item,status:el.value,updated:Date.now()}),'Status updated',false);
  if(!done){el.disabled=false;el.value=item.status;}
});

function backupDialog() {
  openDialog('Backup & restore',`
    <p>${applications.length} application${applications.length===1?'':'s'} and ${bookmarks.length} bookmark${bookmarks.length===1?'':'s'} in this browser.</p>
    <h3>Move to another device</h3><p>Download a backup here. On the other device, open this page and choose Restore file.</p>
    <p class="note inset">The JSON file contains your notes and links in plain text. Keep it private. Clearing site data removes the copy in your browser.</p>
    <div class="dialog-footer">
      <button class="outline" id="restore">${icon('upload')}Restore file</button>
      <button class="primary" id="export">${icon('download')}Download backup</button>
    </div>
    <div class="dialog-footer"><button class="text-button danger push" id="clearData">${icon('trash')}Delete data on this device</button></div>`);
  $('export').onclick=async()=>{
    try {
      const blob=await storage.backupFile();
      const url=URL.createObjectURL(blob);
      const a=document.createElement('a');
      a.download='Free-Pak-Volunteer-'+new Date().toISOString().slice(0,10)+'.json';
      a.href=url;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch {statusMessage('The backup could not be prepared. Please try again.');}
  };
  $('restore').onclick=()=>{$('backupFile').value='';$('backupFile').click();};
  $('clearData').onclick=()=>confirmAction('Delete your data?',
    'All applications, notes and bookmarks for VolunteePK will be removed from this browser. You can only recover them from a backup.',
    'Delete my data',()=>commit(storage.clearLists(),'Applications and bookmarks removed'));
}
$('backupFile').onchange=async event=>{
  const file=event.target.files[0];
  if (!file)return;
  try {
    if (file.size>32*1024*1024) return statusMessage('Choose a backup smaller than 32 MB.');
    const backup=storage.parseBackup(await file.text());
    if(!modal.open)return;
    const total=backup.applications.length+backup.bookmarks.length;
    const conflicts=backup.applications.filter(x=>findApp(x.id)).length+backup.bookmarks.filter(x=>isSaved(x.id)).length;
    openDialog('Review backup',`<p>${esc(file.name)}</p>
    <h3>${backup.applications.length} application${backup.applications.length===1?'':'s'} · ${backup.bookmarks.length} bookmark${backup.bookmarks.length===1?'':'s'}</h3>
    <p>${total-conflicts} new record${total-conflicts===1?'':'s'}. ${conflicts} already here. Other entries will stay unchanged.</p>
    ${conflicts?`<label class="field">Matching entries<select id="conflicts">
    <option value="keep">Keep my current entries</option><option value="replace">Replace matches from backup</option></select></label>`:''}
    <div class="dialog-footer"><button class="outline" data-action="close">Cancel</button>
    <button class="primary" id="doRestore">Restore backup</button></div>`);
    $('doRestore').onclick=async event=>{
      const btn=event.currentTarget;
      const replace=$('conflicts')?.value==='replace';
      btn.disabled=true;
      const ok=await commit(storage.restore(backup,replace),count=>count?'Restored '+count+' '+(count===1?'record':'records'):'No new entries to restore');
      if(ok) clearTrackerFilter();
      else btn.disabled=false;
    };
  } catch {
    statusMessage('Invalid backup. Choose a VolunteePK JSON file. No entries were changed.');
  }
};

function about() {
  openDialog('How it works',`
    <h3>Find a volunteer project</h3><p>Search by role or skill and check a project’s first step. A directory takes you to a list of assignments. Each organisation decides who can join.</p>
    <h3>Apply with the host</h3><p>Use the official link to see current tasks, eligibility and current availability. This independent directory is free. Availability, certificates and jobs are never guaranteed.</p>
    <h3>Track your progress</h3><p>Bookmark a project or track it in My applications. Your notes stay on this device. Use a backup to move them between browsers.</p>
    <div class="dialog-footer"><button class="primary" data-action="close">Got it</button></div>`);
}

function bind() {
  document.querySelectorAll('[data-icon]').forEach(el=>{
    el.outerHTML=icon(el.dataset.icon,el.dataset.icon==='search'?21:18);
  });
  $('areas').innerHTML=Object.entries(fields).filter(([area])=>area==='All'||catalogue.some(x=>x.area===area)).map(([area,[glyph]])=>
    `<button class="chip" data-area="${esc(area)}">${icon(glyph,17)}${esc(area==='Technology'?'IT Volunteer':area)}</button>`
  ).join('');
  $('areas').onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    field=button.dataset.area;
    $('areaSelect').value=field;
    limit=10;
    renderCards();
    button.scrollIntoView({inline:'nearest',block:'nearest'});
  };
  $('query').oninput=()=>{limit=10;renderCards();};
  const short=matchMedia('(max-width:940px)');
  const searchHint=()=>{$('query').placeholder=short.matches?'Role or skill':'Search by role, skill or organisation';};
  short.addEventListener('change',searchHint);
  searchHint();
  $('searchForm').onsubmit=event=>{
    event.preventDefault();
    $('query').blur();
    renderCards();
    $('results').scrollIntoView({block:'start'});
  };
  $('sort').onchange=renderCards;
  for (const [id,list] of [['gridView',false],['listView',true]]) {
    $(id).onclick=()=>{
      $('cards').classList.toggle('list-view',list);
      $('gridView').setAttribute('aria-pressed',String(!list));
      $('listView').setAttribute('aria-pressed',String(list));
    };
  }
  const areaSelect=$('areaSelect'), hostSelect=$('hostSelect');
  for(const area of Object.keys(fields).filter(x=>x!=='All')) { const option=new Option(area,area); option.disabled=!catalogue.some(x=>x.area===area); if(option.disabled) option.textContent=area+' (no listings)'; areaSelect.add(option); }
  for(const org of [...new Set(catalogue.map(x=>x.organisation))].sort()) hostSelect.add(new Option(org,org));
  let host='';
  $('applySidebar').onclick=()=>{
    field=areaSelect.value; host=hostSelect.value; hostSelect.dataset.applied=host; limit=10; renderCards();
  };
  $('sidebarReset').onclick=()=>{
    host=''; hostSelect.dataset.applied=''; hostSelect.value=''; areaSelect.value='All'; resetFilters();
  };
  $('filters').onclick=filterDialog;
  $('reset').onclick=resetFilters;
  $('add').onclick=()=>editor();
  $('appStatus').innerHTML=option('','All statuses','')+choices(storage.statuses);
  $('appStatus').onchange=renderTracker;
  $('appQuery').oninput=renderTracker;
  // Give the whole card a pointer target while preserving text selection and keyboard buttons.
  for (const container of [$('cards'),$('shortlist')]) {
    container.addEventListener('click',event=>{
      const target=event.target.closest('article[data-id]');
      if (target && !event.target.closest('button, a') && !window.getSelection()?.toString()) {
        details(findProject(target.dataset.id));
      }
    });
  }
  document.addEventListener('click',event=>{
    const btn=event.target.closest('[data-action]');
    if(!btn) return;
    const id=btn.closest('[data-id]')?.dataset.id;
    switch(btn.dataset.action) {
      case 'details':details(findProject(id));break;
      case 'bookmark':toggleSave(btn,id);break;
      case 'close':modal.close();break;
      case 'explore':resetFilters();location.hash='explore';break;
      case 'edit':editor(findApp(id));break;
      case 'remove':confirmAction('Delete this application?','This will remove “'+findApp(id).title+'” and its notes from your tracker.','Delete application',()=>commit(storage.deleteApplication(id),'Application removed'));break;
      case 'show-all':clearTrackerFilter();break;
      case 'domain':resetFilters();field=btn.dataset.domain;$('areaSelect').value=field;renderCards();$('results').scrollIntoView({block:'start'});break;
      case 'reset':resetFilters();break;
      case 'backup':backupDialog();break;
      case 'about':about();break;
      case 'reload':location.reload();break;
    }
  });
  window.addEventListener('hashchange',navigate);
  if(channel) channel.onmessage=()=>refresh().catch(failure);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)refresh().catch(failure);
  });
  window.addEventListener('pageshow',event=>{if(event.persisted) refresh().catch(failure);});
}
async function init() {
  let state;
  try {
    state=await storage.start();
  } catch {
    $('storageWarning').textContent='Could not open your saved data. Close other tabs and reload to try again.';
    $('storageWarning').hidden=false;
    $('resultCount').textContent='Loading failed.';
    return;
  }
  ({catalogue,applications,bookmarks}=state);
  if(storage.warnings.length){
    $('storageWarning').hidden=false;
    $('storageWarning').textContent=storage.warnings.join(' ');
  }
  bind();
  repaint();
  navigate();
}
fetch('./db/logos.json').then(r=>r.ok?r.json():{}).then(data=>{
  organisationLogos=data;
  if(catalogue.length) {renderCards();if(currentPage()==='detail') renderDetail();}
}).catch(()=>{});

const adSettings={publisher:'',slot:''};
if(/^ca-pub-\d{16}$/.test(adSettings.publisher) && /^\d+$/.test(adSettings.slot)) {
  const space=$('adSpace');
  const ad=document.createElement('ins');
  ad.className='adsbygoogle ad-unit';
  ad.dataset.adClient=adSettings.publisher;
  ad.dataset.adSlot=adSettings.slot;
  ad.dataset.adFormat='auto';
  ad.dataset.fullWidthResponsive='true';
  space.replaceChildren(ad);
  const script=document.createElement('script');
  script.async=true;
  script.crossOrigin='anonymous';
  script.src='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client='+adSettings.publisher;
  script.onload=()=>{try{(window.adsbygoogle=window.adsbygoogle||[]).push({});}catch{}};
  document.head.append(script);
}
init();
