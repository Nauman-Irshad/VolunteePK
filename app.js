import * as storage from './store.js';
import {icon,fields,symbol} from './icons.js';

const $ = id => document.getElementById(id);
const modal = $('modal');
const pages = ['explore','saved','tracker','learn','detail'];
const emptyFilters = {level:'', time:'', kind:''};
let filters = {...emptyFilters};
let catalogue = [], applications = [], bookmarks = [];
let field = 'All', limit = 10, noticeTimeout, countdown;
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
  document.title=({explore:'Remote volunteering',saved:'Saved opportunities',tracker:'My applications',learn:'Student resources',detail:'Opportunity details'})[page]+' | Free Pak Volunteer';
  if(page!=='learn') stopTimer();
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
const localLogos = {"TED Translators":"M0 7.664v2.223h2.43v6.449H5.1v-6.45h2.43V7.665zm7.945 0v8.672h7.31v-2.223h-4.638v-1.08h4.637v-2.066h-4.637v-1.08h4.637V7.664zm7.759 0v8.672h3.863c3.024 0 4.433-1.688 4.433-4.349 0-2.185-1.021-4.323-3.912-4.323zm2.672 2.223h.85c1.931 0 2.102 1.518 2.102 2.063 0 .815-.243 2.163-1.907 2.163h-1.045z","Humanitarian OpenStreetMap Team":"M2.672 23.969c-.352-.089-.534-.234-1.471-1.168C.085 21.688.014 21.579.018 20.999c0-.645-.196-.414 3.368-3.986 3.6-3.608 3.415-3.451 4.064-3.449.302 0 .378.016.62.14l.277.14 1.744-1.744-.218-.343c-.425-.662-.825-1.629-1.006-2.429a7.657 7.657 0 0 1 1.479-6.44c2.49-3.12 6.959-3.812 10.26-1.588 1.812 1.218 2.99 3.099 3.328 5.314.07.467.07 1.579 0 2.074a7.554 7.554 0 0 1-2.205 4.402 6.712 6.712 0 0 1-1.943 1.401c-.959.483-1.775.71-2.881.803-1.573.131-3.32-.305-4.656-1.163l-.343-.218-1.744 1.744.14.28c.125.241.14.316.14.617.003.651.156.467-3.426 4.049-2.761 2.756-3.186 3.164-3.398 3.261-.271.125-.69.171-.945.106zM17.485 13.95a6.425 6.425 0 0 0 4.603-3.51c1.391-2.899.455-6.306-2.227-8.108-.638-.43-1.529-.794-2.367-.962-.581-.117-1.809-.104-2.414.025a6.593 6.593 0 0 0-2.452 1.064c-.444.315-1.177 1.048-1.487 1.487a6.384 6.384 0 0 0 .38 7.907 6.406 6.406 0 0 0 3.901 2.136c.509.078 1.542.058 2.065-.037zm-3.738 7.376a80.97 80.97 0 0 1-2.196-.651c-.025-.028 1.207-4.396 1.257-4.449.023-.026 4.242 1.152 4.414 1.236.062.026-.003.288-.525 2.102a398.513 398.513 0 0 0-.635 2.236c-.025.087-.069.156-.097.156-.028-.003-1.028-.287-2.219-.631zm2.912.524c0-.053 1.227-4.333 1.246-4.347.047-.034 4.324-1.23 4.341-1.211.019.019-1.199 4.337-1.23 4.36-.02.019-4.126 1.191-4.259 1.218-.054.011-.098 0-.098-.019zm-7.105-1.911c.846-.852 1.599-1.627 1.674-1.728.171-.218.405-.732.472-1.015.026-.118.053-.352.058-.522l.011-.307.182-.051c.103-.028.193-.044.202-.034.023.025-1.207 4.321-1.246 4.36-.02.016-.677.213-1.464.436l-1.425.405 1.537-1.542zm8.289-3.06a1.371 1.371 0 0 1-.059-.187l-.044-.156.156-.028c1.339-.227 2.776-.856 3.908-1.713.16-.125.252-.171.265-.134.054.165.272.95.265.959-.034.034-4.48 1.282-4.492 1.261zm-15.083-1.3c-.05-.039-1.179-3.866-1.264-4.29-.016-.084.146-.044 2.174.536 2.121.604 2.192.629 2.222.74.028.098.011.129-.125.223-.084.059-.769.724-1.523 1.479a63.877 63.877 0 0 1-1.39 1.367c-.016 0-.056-.025-.093-.054zm.821-4.378c-1.188-.343-2.164-.623-2.167-.626-.016-.012 1.261-4.433 1.285-4.46.022-.022 4.422 1.211 4.469 1.252.009.009-.269 1.017-.618 2.239-.576 2.02-.643 2.224-.723 2.22-.05-.003-1.059-.285-2.247-.626zm2.959.538c.012-.031.212-.723.444-1.534l.42-1.476.056.321c.093.556.265 1.188.464 1.741.106.296.187.539.181.545-.008.006-.332.101-.719.212-.389.109-.741.21-.786.224-.058.016-.075.006-.059-.034zM4.905 6.112c-1.187-.339-2.167-.635-2.18-.654-.04-.062-1.246-4.321-1.23-4.338.026-.025 4.31 1.204 4.351 1.246.047.051 1.28 4.379 1.246 4.376L4.91 6.113zm2.148-1.713l-.519-1.806-.078-.28 1.693-.483c.934-.265 1.724-.495 1.76-.508.034-.016-.083.14-.26.336A8.729 8.729 0 0 0 7.69 5.23a4.348 4.348 0 0 0-.132.561c0 .293-.115-.025-.505-1.39z","scikit-learn":"M15.601 5.53c-1.91.035-3.981.91-5.63 2.56-2.93 2.93-2.083 8.53-1.088 9.525.805.804 6.595 1.843 9.526-1.088a9.74 9.74 0 0 0 .584-.643c.043-.292.205-.66.489-1.106a1.848 1.848 0 0 1-.537.176c-.144.265-.37.55-.676.855-.354.335-.607.554-.76.656a.795.795 0 0 1-.437.152c-.35 0-.514-.308-.494-.924-.22.316-.425.549-.612.7a.914.914 0 0 1-.578.224c-.194 0-.36-.09-.496-.273a1.03 1.03 0 0 1-.193-.507 4.016 4.016 0 0 1-.726.583c-.224.132-.47.197-.74.197-.3 0-.543-.096-.727-.288a.978.978 0 0 1-.257-.524v.004c-.3.276-.564.48-.79.611a1.295 1.295 0 0 1-.649.197.693.693 0 0 1-.571-.275c-.145-.183-.218-.43-.218-.739 0-.464.101-1.02.302-1.67.201-.65.445-1.25.733-1.797l.842-.312a.21.21 0 0 1 .06-.013c.063 0 .116.047.157.14.04.095.061.221.061.38 0 .451-.104.888-.312 1.31-.207.422-.532.873-.974 1.352-.018.23-.027.388-.027.474 0 .193.036.345.106.458.071.113.165.169.282.169a.71.71 0 0 0 .382-.13c.132-.084.333-.26.602-.523.028-.418.187-.798.482-1.142.324-.38.685-.569 1.08-.569.206 0 .37.054.494.16a.524.524 0 0 1 .186.417c0 .458-.486.829-1.459 1.114.088.43.32.646.693.646a.807.807 0 0 0 .417-.117c.129-.076.321-.243.575-.497.032-.252.118-.495.259-.728.182-.3.416-.544.701-.73.285-.185.537-.278.756-.278.276 0 .47.127.58.381l.677-.374h.186l-.292.971c-.15.488-.226.823-.226 1.004 0 .19.067.285.202.285.086 0 .181-.045.285-.137.104-.092.25-.232.437-.42v.001c.143-.155.274-.32.392-.494-.19-.084-.285-.21-.285-.375 0-.17.058-.352.174-.545.116-.194.275-.29.479-.29.172 0 .258.088.258.265 0 .139-.05.338-.149.596.367-.04.687-.32.961-.842l.228-.01c1.059-2.438.828-5.075-.83-6.732-1.019-1.02-2.408-1.5-3.895-1.471zm4.725 8.203a8.938 8.938 0 0 1-1.333 2.151 1.09 1.09 0 0 0-.012.147c0 .168.047.309.14.423.092.113.206.17.34.17.296 0 .714-.264 1.254-.787-.001.04-.003.08-.003.121 0 .146.012.368.036.666l.733-.172c0-.2.003-.357.01-.474.01-.157.033-.33.066-.517.02-.11.07-.216.152-.315l.186-.216a5.276 5.276 0 0 1 .378-.397c.062-.055.116-.099.162-.13a.26.26 0 0 1 .123-.046c.055 0 .083.035.083.106 0 .07-.052.236-.156.497-.194.486-.292.848-.292 1.084 0 .175.046.314.136.418a.45.45 0 0 0 .358.155c.365 0 .803-.269 1.313-.808v-.381c-.361.426-.623.64-.784.64-.109 0-.163-.067-.163-.2 0-.1.065-.316.195-.65.19-.486.285-.836.285-1.048a.464.464 0 0 0-.112-.319.36.36 0 0 0-.282-.127c-.165 0-.354.077-.567.233-.213.156-.5.436-.863.84.053-.262.165-.622.335-1.08l-.809.156a6.54 6.54 0 0 0-.399 1.074c-.04.156-.07.316-.092.48a7.447 7.447 0 0 1-.49.45.38.38 0 0 1-.229.08.208.208 0 0 1-.174-.082.352.352 0 0 1-.064-.222c0-.1.019-.214.056-.343.038-.13.12-.373.249-.731l.308-.849zm-17.21-2.927c-.863-.016-1.67.263-2.261.854-1.352 1.352-1.07 3.827.631 5.527 1.7 1.701 4.95 1.21 5.527.632.467-.466 1.07-3.827-.631-5.527-.957-.957-2.158-1.465-3.267-1.486zm12.285.358h.166v.21H15.4zm.427 0h.166v.865l.46-.455h.195l-.364.362.428.684h-.198l-.357-.575-.164.166v.41h-.166zm1.016 0h.166v.21h-.166zm.481.122h.166v.288h.172v.135h-.172v.717c0 .037.006.062.02.075.012.013.037.02.074.02a.23.23 0 0 0 .078-.01v.141a.802.802 0 0 1-.136.014.23.23 0 0 1-.15-.043.15.15 0 0 1-.052-.123v-.79h-.141v-.136h.141zm-3.562.258c.081 0 .15.012.207.038.057.024.1.061.13.11s.045.106.045.173h-.176c-.006-.111-.075-.167-.208-.167a.285.285 0 0 0-.164.041.134.134 0 0 0-.06.117c0 .035.015.065.045.088.03.024.08.044.15.06l.16.039a.47.47 0 0 1 .224.105c.047.046.07.108.07.186a.3.3 0 0 1-.052.175.327.327 0 0 1-.152.116.585.585 0 0 1-.226.041c-.136 0-.24-.03-.309-.088-.069-.059-.105-.149-.109-.269h.176c.004.037.01.065.017.084a.166.166 0 0 0 .034.054c.044.043.112.065.204.065a.31.31 0 0 0 .177-.045.139.139 0 0 0 .067-.119.116.116 0 0 0-.038-.09.287.287 0 0 0-.124-.055l-.156-.038a1.248 1.248 0 0 1-.159-.05.359.359 0 0 1-.098-.061.22.22 0 0 1-.058-.083.32.32 0 0 1-.016-.108c0-.096.036-.174.109-.232a.45.45 0 0 1 .29-.087zm1.035 0a.46.46 0 0 1 .202.043.351.351 0 0 1 .187.212.577.577 0 0 1 .023.126h-.168a.256.256 0 0 0-.078-.168.242.242 0 0 0-.17-.06.248.248 0 0 0-.155.05.306.306 0 0 0-.1.144.662.662 0 0 0-.034.224.58.58 0 0 0 .035.214.299.299 0 0 0 .101.135.261.261 0 0 0 .157.048c.142 0 .227-.084.256-.252h.167a.519.519 0 0 1-.065.22.35.35 0 0 1-.146.138.464.464 0 0 1-.216.048.448.448 0 0 1-.246-.066.441.441 0 0 1-.161-.192.703.703 0 0 1-.057-.293c0-.085.01-.163.032-.233a.522.522 0 0 1 .095-.182.403.403 0 0 1 .15-.117.453.453 0 0 1 .191-.04zm.603.03h.166v1.046H15.4zm1.443 0h.166v1.046h-.166zm-5.05.618c-.08 0-.2.204-.356.611-.155.407-.308.977-.459 1.71.281-.312.509-.662.683-1.05.175-.387.262-.72.262-.999a.455.455 0 0 0-.036-.197c-.025-.05-.056-.075-.093-.075zm4.662 1.797c-.221 0-.431.188-.629.563-.197.376-.296.722-.296 1.038 0 .12.029.216.088.29a.273.273 0 0 0 .223.111c.221 0 .43-.188.625-.565.196-.377.294-.725.294-1.043a.457.457 0 0 0-.083-.29.269.269 0 0 0-.222-.104zm-2.848.007c-.146 0-.285.11-.417.333-.133.222-.2.51-.2.866.566-.159.849-.452.849-.881 0-.212-.077-.318-.232-.318Z","WordPress":"M21.469 6.825c.84 1.537 1.318 3.3 1.318 5.175 0 3.979-2.156 7.456-5.363 9.325l3.295-9.527c.615-1.54.82-2.771.82-3.864 0-.405-.026-.78-.07-1.11m-7.981.105c.647-.03 1.232-.105 1.232-.105.582-.075.514-.93-.067-.899 0 0-1.755.135-2.88.135-1.064 0-2.85-.15-2.85-.15-.585-.03-.661.855-.075.885 0 0 .54.061 1.125.09l1.68 4.605-2.37 7.08L5.354 6.9c.649-.03 1.234-.1 1.234-.1.585-.075.516-.93-.065-.896 0 0-1.746.138-2.874.138-.2 0-.438-.008-.69-.015C4.911 3.15 8.235 1.215 12 1.215c2.809 0 5.365 1.072 7.286 2.833-.046-.003-.091-.009-.141-.009-1.06 0-1.812.923-1.812 1.914 0 .89.513 1.643 1.06 2.531.411.72.89 1.643.89 2.977 0 .915-.354 1.994-.821 3.479l-1.075 3.585-3.9-11.61.001.014zM12 22.784c-1.059 0-2.081-.153-3.048-.437l3.237-9.406 3.315 9.087c.024.053.05.101.078.149-1.12.393-2.325.609-3.582.609M1.211 12c0-1.564.336-3.05.935-4.39L7.29 21.709C3.694 19.96 1.212 16.271 1.211 12M12 0C5.385 0 0 5.385 0 12s5.385 12 12 12 12-5.385 12-12S18.615 0 12 0","Mozilla Common Voice":"M4.819 24H1.75V0H4.82zM7.33 12.242H19.48v-.69L11.562 8.67V6.25l7.918-2.872v-.7H10.1V0h12.149v4.89l-6.445 2.224v.69l6.445 2.224v4.89H7.33zm0-9.565h2.77v2.77H7.33z","pandas":"M16.922 0h2.623v18.104h-2.623zm-4.126 12.94h2.623v2.57h-2.623zm0-7.037h2.623v5.446h-2.623zm0 11.197h2.623v5.446h-2.623zM4.456 5.896h2.622V24H4.455zm4.213 2.559h2.623v2.57H8.67zm0 4.151h2.623v5.447H8.67zm0-11.187h2.623v5.446H8.67Z","OWASP Foundation":"M15.897 20.503c-.384 0-1.782-2.489-1.97-3.198-.393-1.486-.308-2.114-.285-2.314.072-.613.667-.92.703-1.748.01-.256.14-1.535.243-2.534a1.723 1.723 0 0 1-.733-.343c.676.908-.32 1.995-1.767 3.443-1.536 1.536-4.945 2.961-4.945 2.961s1.425-3.41 2.961-4.945c1.13-1.129 2.04-1.983 2.816-1.983.22 0 .427.067.627.216a1.722 1.722 0 0 1-.343-.733c-.999.103-2.278.232-2.534.244-.829.036-1.135.63-1.747.702-.07.008-.194.024-.388.024-.36 0-.963-.054-1.926-.31-.772-.203-3.648-1.84-3.14-2.045.26-.105 1.087-.176 2.175-.176 1.047 0 2.337.066 3.596.23 1.57.205 3.01.463 3.992.656.016-.053.035-.104.058-.154l-1.004-.48s-.8-.92-.715-.984a.02.02 0 0 1 .012-.003c.126 0 .767.733.829.816l.605.202-.284-.249s-.388-1.438-.287-1.472h.004c.106 0 .459 1.25.489 1.34.07.06.303.152.596.32l-.308-.79s.14-1.305.243-1.305h.003c.105.021-.02 1.089-.047 1.221l.51.783a1.31 1.31 0 0 1 .463-.082c.184 0 .374.036.558.107-.236-.502-.218-1.025.095-1.338a.84.84 0 0 1 .353-.209.462.462 0 0 1 .457-.383c.127 0 .254.05.352.148a.497.497 0 0 1 .147.335c.151-.311.329-.73.317-.867-.03-.307-.386-.852-.39-.857a.076.076 0 0 1 .064-.119c.025 0 .05.012.064.035.016.023.381.582.414.927.018.198-.21.696-.333.95a2.227 2.227 0 0 1 .873.874c.245-.12.715-.334.927-.334l.024.001c.345.033.904.399.927.414a.076.076 0 0 1-.084.128c-.005-.004-.55-.36-.857-.39h-.015c-.15 0-.552.171-.852.317.12.004.242.053.335.147a.482.482 0 0 1 .012.681.459.459 0 0 1-.247.128.845.845 0 0 1-.21.354.924.924 0 0 1-.67.255c-.212 0-.441-.055-.667-.16.132.343.142.708.025 1.02l.783.51c.095-.019.666-.088.993-.088.13 0 .222.011.228.04.02.106-1.305.247-1.305.247l-.79-.308c.168.293.26.527.32.596.091.03 1.374.392 1.34.493-.004.012-.026.017-.063.017-.283 0-1.41-.304-1.41-.304l-.248-.284.202.605c.087.065.876.755.813.841-.004.005-.009.007-.016.007-.139 0-.967-.722-.967-.722l-.481-1.004a1.18 1.18 0 0 1-.154.058c.193.982.451 2.422.656 3.992.335 2.569.26 5.261.054 5.77-.016.041-.042.06-.076.06M12 24C5.373 24 0 18.627 0 12S5.373 0 12 0s12 5.373 12 12-5.373 12-12 12m0-22.153C6.393 1.847 1.847 6.393 1.847 12S6.393 22.153 12 22.153 22.153 17.607 22.153 12 17.607 1.847 12 1.847Z","KiCad":"M7.4668 7.3039c-.472.0238-.8477.4142-.8477.8906 0 .4918.3994.8906.8926.8906.4933 0 .8926-.3988.8926-.8906 0-.4918-.3993-.8906-.8926-.8906-.0154 0-.0297-.0008-.0449 0zM.25 8.0109c-.1394 0-.25.1214-.25.254v8.1777c0 .1325.1106.2539.25.2539h8.5215c.1394 0 .248-.1214.248-.254V8.2649c0-.1327-.1083-.2539-.248-.2539h-.2598c.011.0595.0176.121.0176.1836 0 .0605-.0054.1201-.0156.1777h.1445v7.963H.3613v-7.963h6.1485a1.0179 1.0179 0 0 1-.0157-.1777c0-.0628.0066-.1238.0176-.1836zm.2617.5117v7.664h7.9961v-7.664h-.0332a1.025 1.025 0 0 1-.4883.5703.8482.8482 0 0 1-.4746.1426.8483.8483 0 0 1-.4746-.1426 1.025 1.025 0 0 1-.4883-.5703zm21.5606.252c.0966.1084.1562.2266.1797.3555.0116.0615.0175.1992.0175.4101v1.664c-.2753-.2606-.6554-.3906-1.1386-.3906-.3662 0-.6896.1007-.9707.3028-.5946.4276-.8926 1.2249-.8926 2.3906 0 .3515.0469.67.1406.957.1347.41.3487.7335.6387.9707.3075.252.669.379 1.0879.379.495 0 .9034-.1574 1.2226-.4708v.373H24c-.1347-.1492-.2012-.4072-.2012-.7733v-6.168Zm-9.6328.2988c-.785 0-1.463.2873-2.0372.8613-.6209.621-.9316 1.4593-.9316 2.5137 0 .9402.253 1.7238.7598 2.3535.5447.6795 1.2746 1.0196 2.1914 1.0196.577 0 1.0987-.131 1.5644-.3946.2636-.1494.414-.22.4492-.211l-.7304-1.1952c-.3456.3807-.7404.5703-1.1856.5703-.249 0-.4834-.0782-.703-.2363-.4717-.3398-.7071-.9749-.7071-1.9063 0-.328.0322-.628.0996-.9004.205-.8318.6447-1.248 1.3183-1.248.4306 0 .7755.1641 1.0332.4922l.7872-1.1426c-.085-.009-.1964-.0508-.334-.127-.536-.2987-1.0617-.4492-1.5742-.4492zM.5605 9.175H2.625c-.164.164-.2461.4474-.246.8515v1.6133l1.2616-1.5957c.2578-.325.3867-.5674.3867-.7285 0-.0585-.0088-.1054-.0234-.1406h2.2012c-.167.0937-.375.2901-.627.5918-.0673.079-.1856.2247-.3554.4355L3.5703 12.259l1.9727 2.7148c.12.164.2725.3497.457.5547.0498.0527.1211.1144.2148.1875H3.957a.7156.7156 0 0 0 .0254-.1797c0-.1611-.1114-.3946-.334-.6992L2.379 13.1066v1.754c0 .407.082.6914.2461.8554H.5605c.1143-.1142.1866-.2442.2188-.3906.0175-.082.0273-.2355.0273-.461v-4.8379c0-.2255-.0098-.3789-.0273-.4609-.0322-.1464-.1045-.2764-.2188-.3906zm16.2032 1.6386c-.2373 0-.4561.0195-.6582.0605l-.5977.1504c-.2812.0703-.4717.1055-.5683.1055l.4355 1.0488c.41-.2167.8019-.3242 1.1738-.3242.4364 0 .6543.2511.6543.752-.2167-.0116-.3691-.0176-.457-.0176-.618 0-1.0987.083-1.4414.25-.5946.29-.8906.7384-.8906 1.3476 0 .2666.0469.506.1406.7168.1318.2959.3409.5244.6308.6856.2754.1522.5831.2276.92.2246.4745-.006.8623-.1632 1.164-.4707v.373h1.6387c-.0996-.1083-.1621-.2276-.1855-.3594-.0117-.0644-.0176-.2031-.0176-.414V12.794c0-.4305-.0587-.791-.1758-1.084-.2402-.5974-.8284-.8964-1.7656-.8964zm-10.211.0957h1.7266v4.0332c0 .211.0059.3497.0176.4141.0234.1318.086.251.1855.3594H6.5488c.0996-.1083.1602-.2276.1836-.3594.0117-.0644.0176-.2032.0176-.414V11.675c0-.2109-.0059-.3467-.0176-.4082-.0234-.1289-.083-.249-.1797-.3574zM21.623 11.929c.2373 0 .4532.082.6465.246v2.1934c-.2284.1845-.4668.2754-.7129.2754-.4715 0-.707-.4025-.707-1.211 0-1.0016.258-1.5038.7734-1.5038zm-4.793 1.6484c.123 0 .2403.009.3516.0293v.7617c-.1464.252-.38.377-.6992.377-.1728 0-.3154-.046-.4297-.1367-.126-.0996-.1894-.2315-.1894-.3985 0-.2226.1114-.3906.334-.502.1757-.0878.3867-.1308.6328-.1308z","WordPress Polyglots":"M21.469 6.825c.84 1.537 1.318 3.3 1.318 5.175 0 3.979-2.156 7.456-5.363 9.325l3.295-9.527c.615-1.54.82-2.771.82-3.864 0-.405-.026-.78-.07-1.11m-7.981.105c.647-.03 1.232-.105 1.232-.105.582-.075.514-.93-.067-.899 0 0-1.755.135-2.88.135-1.064 0-2.85-.15-2.85-.15-.585-.03-.661.855-.075.885 0 0 .54.061 1.125.09l1.68 4.605-2.37 7.08L5.354 6.9c.649-.03 1.234-.1 1.234-.1.585-.075.516-.93-.065-.896 0 0-1.746.138-2.874.138-.2 0-.438-.008-.69-.015C4.911 3.15 8.235 1.215 12 1.215c2.809 0 5.365 1.072 7.286 2.833-.046-.003-.091-.009-.141-.009-1.06 0-1.812.923-1.812 1.914 0 .89.513 1.643 1.06 2.531.411.72.89 1.643.89 2.977 0 .915-.354 1.994-.821 3.479l-1.075 3.585-3.9-11.61.001.014zM12 22.784c-1.059 0-2.081-.153-3.048-.437l3.237-9.406 3.315 9.087c.024.053.05.101.078.149-1.12.393-2.325.609-3.582.609M1.211 12c0-1.564.336-3.05.935-4.39L7.29 21.709C3.694 19.96 1.212 16.271 1.211 12M12 0C5.385 0 0 5.385 0 12s5.385 12 12 12 12-5.385 12-12S18.615 0 12 0","GitHub":"M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"};
function brand(role) {
  const path=localLogos[role.organisation];
  if(!path) return `<span class="brand-art"><strong>${esc(role.organisation)}</strong></span>`;
  return `<span class="brand-art"><svg role="img" aria-label="${esc(role.organisation)}" viewBox="0 0 24 24" width="56" height="56" fill="#08785c"><path d="${path}"/></svg></span>`;
}
function assignmentCard(role) {
  return `<article class="card assignment" data-id="${esc(role.id)}">
    <div class="assignment-banner">${brand(role)}<span class="mode-label">${esc(role.modality||'Remote')}</span></div>
    <div class="assignment-body"><h3><button data-action="details">${esc(role.title)}</button></h3>
    <p class="assignment-org">${esc(role.organisation)}</p>
    <div class="compact-facts"><span>${icon('globe',13)} ${esc(role.location||'Online')}</span>
    <span>${icon('clock',13)} ${esc(role.time)}</span>
    <span class="deadline">${icon('clock',13)} ${esc(role.deadline||'Check host deadline')}</span></div></div></article>`;
}
function renderCards() {
  const query=$('query').value;
  const rows=catalogue.filter(item=>
    (!$('hostSelect')?.value || !$('hostSelect').dataset.applied || item.organisation===$('hostSelect').dataset.applied) &&
    (field==='All'||item.area===field) &&
    Object.entries(filters).every(([key,value])=>!value||item[key]===value) && matches(item,query)
  );
  const sort=$('sort').value;
  if(sort!=='rank') rows.sort((a,b)=>a[sort].localeCompare(b[sort],'en'));
  const numActive=Object.values(filters).filter(Boolean).length;
  $('filterCount').hidden=!numActive;
  $('filterCount').textContent=numActive;
  $('filters').classList.toggle('active',Boolean(numActive));
  $('reset').hidden=!query&&!numActive&&field==='All';
  $('resultCount').textContent=rows.length===1?'1 opportunity':rows.length+' opportunities';
  $('cards').innerHTML=rows.length?rows.slice(0,limit).map(assignmentCard).join(''):
    (catalogue.length ? none('search','No matching opportunities','Try a broader search or remove a filter.','reset','Clear search'):
      none('globe','Directory unavailable','Check your connection and try again.','reload','Reload directory'));
  $('more').hidden=rows.length<=limit;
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
function renderDetail() {
  let id='';
  try {id=decodeURIComponent(location.hash.slice('#opportunity/'.length));} catch {}
  const role=findProject(id);
  if(!role) {
    $('detailContent').innerHTML='<p>Opportunity unavailable.</p><a href="#explore">Back to opportunities</a>';
    return;
  }
  $('detailContent').innerHTML=`<a class="plain" href="#roles">← Back to opportunities</a>
    <div class="detail-hero">${brand(role)}<div><p class="assignment-org">${esc(role.organisation)}</p>
    <h1>${esc(role.title)}</h1><span class="mode-label static">${esc(role.modality||'Remote')}</span></div></div>
    <div class="detail-facts">
      <div><strong>Work location</strong><p>${esc(role.location||'Online')}</p></div>
      <div><strong>Duration</strong><p>${esc(role.time)}</p></div>
      <div><strong>Opportunity type</strong><p>${esc(role.kind)}</p></div>
      <div><strong>Experience</strong><p>${esc(role.level)}</p></div>
      <div><strong>Application deadline</strong><p class="deadline">${esc(role.deadline||'Not provided by host')}</p></div>
      <div><strong>Area of expertise</strong><p>${esc(role.area)}</p></div>
    </div>
    <section class="detail-section"><h2>About the opportunity</h2><p>${esc(role.summary)}</p>${tags(role)}</section>
    <section class="detail-section"><h2>Requirements and next steps</h2><p>${esc(role.firstStep)}</p></section>
    <p class="note inset">Check eligibility and availability with the host. Free Pak Volunteer does not collect application fees.</p>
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
      ${row.due||row.url ? `<div class="short-line">
      ${row.due?`<span>Due ${new Date(row.due+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</span>`:''}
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
        <label class="field">Deadline (optional)<input name="due" type="date" value="${esc(app?.due)}" max="9999-12-31"></label>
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
      const row=storage.application({...values,id:rowId,updated:Date.now()});
      if(await commit(storage.saveApplication(row),app?'Changes saved':'Added to My applications')) clearTrackerFilter();
    } catch {statusMessage('Check the date and details, then try again.');}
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
    'All applications, notes and bookmarks for Free Pak Volunteer will be removed from this browser. You can only recover them from a backup.',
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
    statusMessage('Invalid backup. Choose a Free Pak Volunteer JSON file. No entries were changed.');
  }
};

function stopTimer() {
  clearInterval(countdown);
  countdown=null;
  $('clock').textContent='1:00';
  $('timer').textContent='Start practice';
}
$('timer').onclick=()=>{
  if(countdown)return stopTimer();
  const end=Date.now()+60000;
  $('timer').textContent='Stop practice';
  countdown=setInterval(()=>{
    const remaining=Math.ceil((end-Date.now())/1000);
    if(remaining<1){stopTimer();showToast('Time is up. Try again with one specific result.');}
    else if(remaining<60) $('clock').textContent='0:'+String(remaining).padStart(2,'0');
  },250);
};
function compose() {
  openDialog('Draft a volunteer email',`
    <form id="emailForm">
    <label class="field">Team or organisation<input name="team" maxlength="100" placeholder="Organisation name"></label>
    <label class="field">Your skills<input name="skills" maxlength="150" placeholder="e.g. Python and data analysis"></label>
    <label class="field">One example of your work<input name="example" maxlength="240" placeholder="I cleaned survey data for a student project."></label>
    <label class="field">Email draft<textarea id="draft" rows="9"></textarea></label>
    <p class="note">Edit the draft before copying. Nothing is sent or stored.</p>
    <div class="dialog-footer"><button type="button" class="outline" data-action="close">Close</button>
    <button type="button" id="copy" class="primary">${icon('copy')}Copy email</button></div>
    </form>`);
  const form=$('emailForm'), draft=$('draft');
  const update=()=>{
    const {team,skills,example}=Object.fromEntries(new FormData(form));
    draft.value=`Dear ${team.trim()||'[organisation]'} team,\n\nI’m a student interested in volunteering remotely with your team. I can help with ${skills.trim()||'[your skills]'}. ${example.trim()||'[Describe one relevant project and your contribution.]'}\n\nDo you have a project where these skills would be useful? I’d be happy to share my CV and a sample of my work.\n\nBest regards,\n[Your name]`;
  };
  update();
  form.onsubmit=e=>e.preventDefault();
  form.querySelectorAll('input').forEach(input=>input.addEventListener('input',update));
  $('copy').onclick=async event=>{
    const button=event.currentTarget;
    try{ await navigator.clipboard.writeText(draft.value); button.textContent='Copied';}
    catch { draft.focus();draft.select();button.textContent='Select and copy'; }
  };
}

function about() {
  openDialog('How it works',`
    <h3>Find a volunteer project</h3><p>Search by role or skill and check a project’s first step. A directory takes you to a list of assignments. Each organisation decides who can join.</p>
    <h3>Apply with the host</h3><p>Use the official link to see current tasks, eligibility and deadlines. This independent directory is free. Availability, certificates and jobs are never guaranteed.</p>
    <h3>Track your progress</h3><p>Bookmark a project or track it in My applications. Your notes stay on this device. Use a backup to move them between browsers.</p>
    <div class="dialog-footer"><button class="primary" data-action="close">Got it</button></div>`);
}

function bind() {
  document.querySelectorAll('[data-icon]').forEach(el=>{
    el.outerHTML=icon(el.dataset.icon,el.dataset.icon==='search'?21:18);
  });
  $('areas').innerHTML=Object.entries(fields).map(([area,[glyph]])=>
    `<button class="chip" data-area="${esc(area)}">${icon(glyph,17)}${esc(area)}</button>`
  ).join('');
  $('areas').onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    field=button.dataset.area;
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
  for(const area of Object.keys(fields).filter(x=>x!=='All')) areaSelect.add(new Option(area,area));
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
  $('more').onclick=()=>{
    const first=limit;
    limit+=10;renderCards();
    $('cards').children[first]?.querySelector('h3 button')?.focus({preventScroll:true});
  };
  $('add').onclick=()=>editor();
  $('appStatus').innerHTML=option('','All statuses','')+choices(storage.statuses);
  $('appStatus').onchange=renderTracker;
  $('appQuery').oninput=renderTracker;
  $('compose').onclick=compose;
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
init();
