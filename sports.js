function plural(n,sing,plur){return Number(n)===1?sing:plur}
/* Mi Todo · Centro deportivo conectado
 * Fuentes públicas: ESPN scoreboard (no oficial), OpenF1 y TheSportsDB.
 * Preferencias y caché se guardan dentro de la configuración local cifrada.
 */
(function(){
"use strict";
const FOOTBALL=[
 ["esp.1","LaLiga · España"],["eng.1","Premier League · Inglaterra"],["ita.1","Serie A · Italia"],["ger.1","Bundesliga · Alemania"],["fra.1","Ligue 1 · Francia"],["ned.1","Eredivisie · Países Bajos"],["por.1","Primeira Liga · Portugal"],["eng.fa","FA Cup · Inglaterra"],["eng.league_cup","EFL Cup · Inglaterra"],["esp.copa_del_rey","Copa del Rey · España"],["uefa.champions","Champions League"],["uefa.europa","Europa League"],["uefa.europa.conf","Conference League"],["uefa.nations","Nations League"],["fifa.world","Mundial FIFA"],["conmebol.libertadores","Copa Libertadores"],["conmebol.sudamericana","Copa Sudamericana"],["bra.1","Brasileirão · Brasil"],["arg.1","Liga Profesional · Argentina"],["mex.1","Liga MX · México"],["usa.1","MLS · Estados Unidos"],["col.1","Primera A · Colombia"],
 ["esp.2","LaLiga Hypermotion · España"],["esp.super_cup","Supercopa de España"],["esp.w.1","Liga F · España"],["eng.2","Championship · Inglaterra"],["eng.3","League One · Inglaterra"],["eng.4","League Two · Inglaterra"],["eng.charity","Community Shield · Inglaterra"],["ger.2","2. Bundesliga · Alemania"],["ger.dfb_pokal","Copa alemana · Alemania"],["ita.2","Serie B · Italia"],["ita.coppa_italia","Coppa Italia · Italia"],["fra.2","Ligue 2 · Francia"],["sco.1","Premiership · Escocia"],["bel.1","Pro League · Bélgica"],["tur.1","Süper Lig · Turquía"],["ksa.1","Saudi Pro League · Arabia Saudí"],["jpn.1","J1 League · Japón"],["aus.1","A-League · Australia"],["uefa.wchampions","Champions League femenina"],["uefa.euro","Eurocopa"],["conmebol.america","Copa América"],["bra.2","Brasileirão Serie B · Brasil"],["arg.copa","Copa Argentina"]
];
const FEATURED_FOOTBALL=["esp.1","eng.1","ita.1","ger.1","fra.1","uefa.champions","uefa.europa","uefa.europa.conf"];
const BASKETBALL=[["nba","NBA"],["wnba","WNBA"],["mens-college-basketball","NCAA masculina"],["womens-college-basketball","NCAA femenina"],["euroleague","EuroLeague"],["nba-development","NBA G League"],["fiba","FIBA · Mundial y torneos"],["mens-olympics-basketball","Juegos Olímpicos · Baloncesto masculino"],["nbl","NBL · Australia"]];
const FEATURED_BASKETBALL=["nba","wnba","euroleague","mens-college-basketball","womens-college-basketball"];
const DAILY_SCOREBOARD_LEAGUES=new Set(["fiba","mens-olympics-basketball"]);
const TSDB_COMPETITIONS={tennis:[["4464","ATP Tour"],["4517","WTA Tour"]],motogp:[["4407","MotoGP"],["4436","Moto2"],["4437","Moto3"],["4454","WorldSBK"]]};
const TSDB_OTHER_COMPETITIONS={
 "American Football":[["4391","NFL"]],
 "Baseball":[["4424","MLB"]],
 "Cricket":[["4460","Indian Premier League"]],
 "Golf":[["4425","PGA Tour"]],
 "Ice Hockey":[["4380","NHL"]],
 "Rugby":[["4430","French Top 14"]],
 "Volleyball":[["5616","CEV Champions League"]]
};
const OTHER_SPORTS=["American Football","Baseball","Cricket","Golf","Ice Hockey","Rugby","Volleyball"];
const SPORTS=[
 {id:"football",label:"Fútbol",emoji:"⚽",kind:"espn",path:"soccer",leagues:FOOTBALL},
 {id:"basketball",label:"Baloncesto",emoji:"🏀",kind:"espn",path:"basketball",leagues:BASKETBALL},
 {id:"tennis",label:"Tenis",emoji:"🎾",kind:"tsdb",api:"Tennis"},
 {id:"f1",label:"Fórmula 1",emoji:"🏎️",kind:"openf1"},
 {id:"motogp",label:"MotoGP",emoji:"🏍️",kind:"tsdb",api:"Motorsport"},
 {id:"other",label:"Otros deportes",emoji:"🏆",kind:"tsdb",api:"All"}
];
const DAY_MS=86400000;
// Corrección de ciudad del recinto: las fuentes devuelven "Paris" para el
// Stade de l'Aube, pero el estadio está en Troyes, no en París.
const VENUE_CITY_FIX={"Stade de l'Aube":"Troyes"};
function normalizeVenue(venue,city){
 const name=String(venue||"").trim().toLowerCase();
 for(const [known,correctCity] of Object.entries(VENUE_CITY_FIX)){
  if(name===known.toLowerCase())return correctCity;
 }
 return city;
}
let current={sport:"football",league:"featured",query:"",dateOffset:0,otherSport:"Baseball",newsFilter:"Todos",newsShown:3,statusFilter:"Todos",standingsLeague:"esp.1",leadersLeague:"esp.1",todayFilter:"todos"};
let mountedRoot=null, mountedSettings={}, persistSettings=async()=>{}, manualRecords=[], refreshGeneration=0, mountedDeps={};
const safe=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const dateKey=d=>{const x=new Date(d);return x.getFullYear()+String(x.getMonth()+1).padStart(2,"0")+String(x.getDate()).padStart(2,"0")};
const dayISO=d=>{const x=new Date(d);return x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")+"-"+String(x.getDate()).padStart(2,"0")};
const localDate=(offset=0)=>{const d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+offset);return d};
const formatDate=d=>{if(!d)return "Fecha por confirmar";const x=new Date(d);return Number.isNaN(x.getTime())?safe(d):x.toLocaleString("es-ES",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})};
const sportFor=id=>SPORTS.find(s=>s.id===id)||SPORTS[0];
const cacheKey=(sport,league,offset,other)=>sport+":"+league+":"+offset+":"+((other)||"");
const cacheFor=(settings,key)=>settings?.cache?.[key]||null;
const favFor=(settings,key)=>Array.isArray(settings?.[key])?settings[key]:[];
/* Frescura de caché con reloj (auditoría 4, E-6): una fecha futura
   da edad negativa y antes contaba como fresca en hoy/clasificaciones/
   noticias/montaje, así que con el reloj atrasado no se refrescaba
   nunca ni se avisaba. Tolerancia de 5 min para desfases normales;
   más allá, no es fresca y se declara el posible reloj atrasado. */
const CLOCK_SKEW_MS=5*60*1000;
function cacheAgeMs(fetchedAt,now=Date.now()){
 const t=fetchedAt?new Date(fetchedAt).getTime():NaN;
 return Number.isFinite(t)?now-t:Infinity;
}
function isCacheFresh(fetchedAt,maxAgeMs,now=Date.now()){
 const age=cacheAgeMs(fetchedAt,now);
 return age>=-CLOCK_SKEW_MS&&age<maxAgeMs;
}
function clockSuspectCache(fetchedAt,now=Date.now()){
 return cacheAgeMs(fetchedAt,now)<-CLOCK_SKEW_MS;
}
function clockSuspectNote(fetchedAt,now){
 return clockSuspectCache(fetchedAt,now)
  ? " La fecha guardada ("+new Date(fetchedAt).toLocaleString("es-ES")+") es posterior a la hora de tu dispositivo: el reloj puede estar atrasado. Comprueba la fecha y la hora en los ajustes del dispositivo."
  : "";
}
/* Estado del partido siempre en español (auditoría 4, estático 2):
   antes un estado desconocido se pintaba crudo en inglés («ET»,
   «Extra Time», «Break Time», «Awaiting Updates») y un status no
   string de una caché manipulada lanzaba al hacer toLowerCase. */
function statusLabel(e){
 const raw=typeof e?.status==="string"?e.status.trim():"";
 const s=raw.toLowerCase();
 if((e?.competition==="MLB"||e?.sport==="Baseball")&&s==="canc")return "Estado por verificar";
 if(/^(ft|aet|pen|final|finished)$/.test(s)||/final|finished|ended|completed|full time|after extra time|after penalties|finalizad|\baet\b/.test(s))return "Finalizado";
 if(/postpon|cancel|suspend|abandon|interrupted|delayed|aplazad|cancelad|suspendid|interrumpid|retrasad/.test(s))return "Aplazado / cancelado";
 if(/^(et|extra time|prórroga|prorroga)$/.test(s)||/\bextra time\b/.test(s))return "Prórroga";
 if(/^(break time|break|descanso)$/.test(s)||/\bbreak time\b/.test(s))return "Descanso";
 if(/awaiting|pending updates|to be confirmed/.test(s))return "Por confirmar";
 if(/^(1h|2h|ht|halftime|live|in progress|q[1-4]|[1-4]q|ot|overtime)$/.test(s)||/live|in progress|half|quarter|period|en directo|\b1st half\b|\b2nd half\b/.test(s))return "En directo";
 if(/^(ns|tbd|scheduled)$/.test(s)||/scheduled|pre.?game|not started|programad|upcoming/.test(s))return "Programado";
 /* Estados propios ya en español (eventos guardados a mano). */
 if(/^(próximo|proximo|guardado|en directo|descanso|prórroga|pendiente|confirmado)$/.test(s))return raw;
 /* Desconocido: nunca inglés crudo. Con marcador, está en juego;
    sin él, por confirmar. */
 return String(e?.result||"").trim()?"En juego":"Por confirmar";
}
function filterCalendarWindow(events,offset){
 const first=dayISO(localDate(offset)),last=dayISO(localDate(offset+29));
 return (events||[]).filter(event=>{
  if(event.error)return true;
  if(!event.date)return false;
  const timestamp=new Date(event.date);
  if(!Number.isFinite(timestamp.getTime()))return false;
  const localDay=dayISO(timestamp);
  return localDay>=first&&localDay<=last;
 });
}
async function fetchJSON(url,timeout=14000){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);
 try{const response=await fetch(url,{headers:{Accept:"application/json"},signal:controller.signal,cache:"no-store"});if(!response.ok)throw new Error("HTTP "+response.status);return await response.json()}
 finally{clearTimeout(timer)}
}
function normalizeESPN(event,leagueName,leagueCode){
 const comp=event.competitions?.[0]||{},teams=comp.competitors||event.competitors||[];
 const home=teams.find(t=>t.homeAway==="home")||teams[0],away=teams.find(t=>t.homeAway==="away")||teams[1];
 const state=comp.status?.type?.description||comp.status?.type?.name||comp.status?.type?.state||event.status?.type?.description||event.status?.type?.name||event.status?.type?.state||"Estado por confirmar";
 const score=t=>t?.score??"";
 const h=home?.team?.displayName||home?.team?.name||home?.athlete?.displayName||"Por confirmar";
 const a=away?.team?.displayName||away?.team?.name||away?.athlete?.displayName||"Por confirmar";
 const teamStats=teams.map(t=>({team:t.team?.displayName||t.team?.name||"Equipo",stats:(t.statistics||[]).map(x=>({name:x.abbreviation||x.name||"",value:x.displayValue||x.value||""})).filter(x=>x.name&&x.value)})).filter(t=>t.stats.length);
 const leaders=(comp.leaders||event.leaders||[]).map(group=>({name:group.displayName||group.name||"",leaders:(group.leaders||[]).slice(0,2).map(x=>({name:x.athlete?.displayName||x.athlete?.fullName||"Jugador",value:x.displayValue||x.value||""}))})).filter(x=>x.leaders.length);
 return {id:"espn-"+event.id,title:(h==="Por confirmar"&&a==="Por confirmar")?"Partido por confirmar":h+" vs "+a,home:h,away:a,date:event.date||comp.date||"",status:state,result:score(home)!==""||score(away)!==""?score(home)+" - "+score(away):"",competition:leagueName,venue:comp.venue?.fullName||"",city:normalizeVenue(comp.venue?.fullName||"",comp.venue?.address?.city||""),url:comp.links?.find(x=>x.href)?.href||event.links?.find(x=>x.href)?.href||"https://www.espn.com/",source:"ESPN (fuente no oficial)",sport:"",leagueCode:leagueCode||"",teamStats,leaders};
}
function monthKey(date){return date.getFullYear()+String(date.getMonth()+1).padStart(2,"0")}
function monthsInWindow(offset){
 const first=localDate(offset),last=localDate(offset+29),keys=[];
 const cursor=new Date(first.getFullYear(),first.getMonth(),1,12);
 const finish=new Date(last.getFullYear(),last.getMonth(),1,12);
 while(cursor<=finish){keys.push(monthKey(cursor));cursor.setMonth(cursor.getMonth()+1)}
 return keys;
}
async function fetchESPN(sport,league,offset){
 const codes=league==="featured"?(sport.id==="football"?FEATURED_FOOTBALL:FEATURED_BASKETBALL):[league];
 const leagueNames=new Map((sport.leagues||[]).map(x=>[x[0],x[1]]));
 const months=monthsInWindow(offset),tasks=codes.flatMap(id=>months.map(month=>({id,name:leagueNames.get(id)||id,month})));
 const rows=[],failures=new Map();let cursor=0;
 const workers=Array.from({length:4},async()=>{
  while(cursor<tasks.length){
   const task=tasks[cursor++];
   const url="https://site.api.espn.com/apis/site/v2/sports/"+sport.path+"/"+task.id+"/scoreboard?dates="+task.month+"&limit=1000";
   try{
    const json=await fetchJSON(url);
    if(!json||!Array.isArray(json.events))throw new Error("Respuesta ESPN no válida");
    for(const ev of json.events){if(ev?.id)rows.push(normalizeESPN(ev,task.name,task.id))}
   }catch(error){failures.set(task.id,(failures.get(task.id)||0)+1)}
  }
 });
 await Promise.all(workers);
 for(const [id,failedMonths] of failures){
  const name=leagueNames.get(id)||id;
  rows.push({id:"notice-"+id,title:"Calendario incompleto: "+name,competition:name,date:"",status:"Fuente no disponible",result:"",url:"https://www.espn.com/",source:"ESPN (fuente no oficial)",error:true,failedMonths});
 }
 return [...new Map(rows.map(event=>[event.id,event])).values()].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));
}
async function fetchTheSportsDB(sport,offset,otherSport,selectedLeague="featured"){
 const apiSport=otherSport||sport.api,leagueOptions=TSDB_COMPETITIONS[sport.id]||(sport.id==="other"?(TSDB_OTHER_COMPETITIONS[apiSport]||[]):[]),selected=leagueOptions.find(x=>x[0]===selectedLeague),leagueFilter=selected?.[0]||"",leagueName=selected?.[1]||"",days=Array.from({length:30},(_,i)=>dayISO(localDate(offset+i)));
 let cursor=0;
 const workers=Array.from({length:2},async()=>{
  const rows=[];
  while(cursor<days.length){
   const d=days[cursor++],url="https://www.thesportsdb.com/api/v1/json/123/eventsday.php?d="+encodeURIComponent(d)+(apiSport&&apiSport!=="All"?"&s="+encodeURIComponent(apiSport):"")+(leagueFilter?"&l="+encodeURIComponent(leagueFilter):"");
   try{
    const json=await fetchJSON(url,10000);
    if(!json||!(json.events===null||Array.isArray(json.events)))throw new Error("Respuesta TheSportsDB no válida");
    rows.push(...(json.events||[]).filter(e=>e&&e.idEvent).map(e=>({id:"tsdb-"+e.idEvent,title:e.strEvent||"Evento deportivo",home:e.strHomeTeam||"",away:e.strAwayTeam||"",date:e.strTimestamp||((e.dateEvent||d)+"T"+(e.strTime||"12:00:00")),status:e.strStatus||"Programado",result:[e.intHomeScore,e.intAwayScore].filter(x=>x!==null&&x!==undefined&&x!=="").join(" - "),competition:e.strLeague||leagueName||apiSport,venue:e.strVenue||"",city:normalizeVenue(e.strVenue||"",e.strCity||""),url:"https://www.thesportsdb.com/event/"+e.idEvent,source:"TheSportsDB",sport:apiSport})));
   }catch(error){rows.push({id:"tsdb-error-"+d,title:"No se pudo consultar el calendario del "+d,competition:apiSport||sport.label,date:d,status:"Fuente no disponible",source:"TheSportsDB",error:true})}
  }
  return rows;
 });
 const groups=await Promise.all(workers),flat=groups.flat(),events=flat.filter(e=>!e.error),unique=[...new Map(events.map(e=>[e.id,e])).values()],failures=flat.filter(e=>e.error);
 if(!unique.length&&failures.length)return [{id:"tsdb-unavailable",title:"No se pudo consultar el calendario de los próximos 30 días",competition:apiSport||sport.label,date:"",status:"Fuente no disponible",source:"TheSportsDB",error:true}];
 return [...unique,...failures].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||"")));
}
async function fetchOpenF1(offset=0){
 const start=localDate(offset),end=localDate(offset+29),years=[...new Set([start.getFullYear(),end.getFullYear()])],meetings=[],sessions=[],warnings=[];
 for(const year of years){
  const meetingRows=await fetchJSON("https://api.openf1.org/v1/meetings?year="+year,12000);
  if(!Array.isArray(meetingRows))throw new Error("OpenF1 devolvió un calendario de Grandes Premios no válido.");
  meetings.push(...meetingRows);
  try{const sessionRows=await fetchJSON("https://api.openf1.org/v1/sessions?year="+year,12000);if(!Array.isArray(sessionRows))throw new Error("Respuesta de sesiones no válida");sessions.push(...sessionRows)}catch(error){warnings.push({id:"openf1-sessions-"+year,title:"Sesiones no disponibles para "+year,competition:"Fórmula 1",date:"",status:"Fuente no disponible",source:"OpenF1",error:true})}
 }
 const events=meetings.filter(m=>m&&m.meeting_key!==null&&m.meeting_key!==undefined&&Number.isFinite(new Date(m.date_start).getTime())&&Number.isFinite(new Date(m.date_end).getTime())&&new Date(m.date_end)>=start&&new Date(m.date_start)<=end).map(m=>{
  const related=sessions.filter(session=>session&&session.meeting_key===m.meeting_key&&Number.isFinite(new Date(session.date_start).getTime())&&new Date(session.date_start)>=start&&new Date(session.date_start)<=end).sort((a,b)=>String(a.date_start).localeCompare(String(b.date_start)));
  const year=new Date(m.date_start).getFullYear();
  return {id:"openf1-"+m.meeting_key,title:m.meeting_official_name||m.meeting_name||"Gran Premio",home:"",away:"",date:m.date_start,status:m.is_cancelled===true?"Cancelado":(new Date(m.date_end)<new Date()?"Finalizado":"Programado"),result:"",competition:"Campeonato del Mundo de Fórmula 1",venue:m.circuit_short_name||m.location||"",city:m.country_name||"",url:"https://www.formula1.com/en/racing/"+year+".html",source:"OpenF1",sport:"Fórmula 1",sessions:related.map(session=>({name:session.session_name||"Sesión",date:session.date_start}))};
 });
 return [...events,...warnings];
}
async function fetchEvents(){
 const sport=sportFor(current.sport);
 if(sport.kind==="espn")return fetchESPN(sport,current.league,current.dateOffset);
 if(sport.kind==="openf1")return fetchOpenF1(current.dateOffset);
 return fetchTheSportsDB(sport,current.dateOffset,current.sport==="other"?current.otherSport:sport.api,current.league);
}
function eventCard(e,settings){
 if(e.error)return '<article class="sports-event sports-unavailable"><div><b>'+safe(e.title)+'</b><small>'+safe(e.competition)+'</small></div><span class="sports-state">Sin conexión</span></article>';
 const status=statusLabel(e),live=status==="En directo",teams=[e.home,e.away].filter(Boolean),favTeams=favFor(settings,"favoriteTeams"),favComps=favFor(settings,"favoriteCompetitions");
 const teamButtons=teams.map(t=>'<button class="sports-fav '+(favTeams.includes(t)?"is-favorite":"")+'" data-fav-team="'+safe(t)+'" title="Guardar equipo favorito">'+(favTeams.includes(t)?"♥":"♡")+' '+safe(t)+'</button>').join("");
 const comp=e.competition?'<button class="sports-fav sports-comp-fav '+(favComps.includes(e.competition)?"is-favorite":"")+'" data-fav-comp="'+safe(e.competition)+'" title="Guardar competición favorita">'+(favComps.includes(e.competition)?"♥":"♡")+' '+safe(e.competition)+'</button>':"";
 const stats=e.teamStats?.length?'<details class="sports-event-details"><summary>Estadísticas del partido</summary><div class="sports-stat-grid">'+e.teamStats.map(t=>'<div class="sports-stat-team"><b>'+safe(t.team)+'</b>'+t.stats.map(x=>'<span>'+safe(x.name)+': <strong>'+safe(x.value)+'</strong></span>').join("")+'</div>').join("")+'</div></details>':"";
 const watch=watchInfo(e),watchHTML=watch.known?'<div class="sports-watch sports-watch--'+safe(watch.access)+'"><b>📺 Dónde verlo en España:</b> '+safe(watch.label)+' · '+safe(watch.detail)+(watch.links?.length?' '+watch.links.map(l=>'<a href="'+safe(l.url)+'" target="_blank" rel="noopener noreferrer">'+safe(l.name)+' ↗</a>').join(" · "):"")+'</div>':"";
 const actions=e.date?'<div class="sports-match-actions"><button type="button" class="btn secondary" data-match-ics="'+safe(e.id)+'">📅 Apple Calendar (.ics)</button><button type="button" class="btn secondary" data-match-whatsapp="'+safe(e.id)+'">Compartir por WhatsApp</button></div>':"";
 const leaders=e.leaders?.length?'<details class="sports-event-details"><summary>Jugadores destacados</summary><div class="sports-leaders">'+e.leaders.map(g=>'<div><b>'+safe(g.name)+'</b>'+g.leaders.map(x=>'<span>'+safe(x.name)+' · '+safe(x.value)+'</span>').join("")+'</div>').join("")+'</div></details>':"";
 return '<article class="sports-event sports-event--link" data-match-detail="'+safe(e.id)+'" title="Toca para ver el detalle del partido"><div class="sports-event-date">'+safe(formatDate(e.date))+'</div><div class="sports-event-main"><div class="sports-event-comp">'+comp+'</div><b>'+safe(e.title)+'</b>'+(e.result?'<div class="sports-score">'+safe(e.result)+'</div>'+(e.competition==="MLB"||e.sport==="Baseball"?'<small class="sports-data-warning">Marcador de TheSportsDB: contrástalo con la fuente oficial</small>':""):"")+'<div class="sports-team-favs">'+teamButtons+'</div><small>'+safe([e.venue,e.city].filter(Boolean).join(" · ")||e.source||"")+'</small>'+(e.sessions?.length?'<div class="sports-sessions">'+e.sessions.map(x=>'<span>'+safe(x.name)+': '+safe(formatDate(x.date))+'</span>').join("")+'</div>':"")+watchHTML+actions+stats+leaders+'</div><div class="sports-event-side"><span class="sports-state '+(live?"is-live":"")+'">'+safe(status)+'</span><a href="'+(isHttpUrl(e.url)?safe(e.url):"#")+'" target="_blank" rel="noopener noreferrer">Fuente ↗</a></div></article>';
}

/* ---------- Hoy en TV deportes / dónde verlo (Mi-TV → Mi Todo) ----------
   Datos de emisión LEGALES y conservadores para España, editables en
   WATCH_RULES. Verificados el 2026-12-19 con el criterio de Mi-TV:
   «gratis» solo si está confirmado para ese partido; el partido en
   abierto semanal de DAZN en LaLiga es «comprobar», nunca confirmado
   para un partido concreto; Champions/Europa/Conference son de pago
   en Movistar Plus+ (UEFA.tv solo resúmenes); el resto de LaLiga es
   de pago en Movistar Plus+/DAZN. Sin enlaces piratas ni VPN: solo
   webs oficiales. Si una competición no está en la tabla se dice
   «sin datos confirmados», no se inventa un canal. */
const WATCH_VERIFIED="2026-12-19";
const WATCH_LINKS={
 rtve:{name:"RTVE Play",url:"https://www.rtve.es/play/"},
 dazn:{name:"DAZN",url:"https://www.dazn.com/"},
 movistar:{name:"Movistar Plus+",url:"https://www.movistarplus.es/"},
 uefa:{name:"UEFA.tv (resúmenes)",url:"https://www.uefa.tv/"}
};
const WATCH_RULES=[
 {codes:["esp.1"],pattern:/^LaLiga · España$|^LaLiga$/,access:"comprobar",label:"Gratis por comprobar",detail:"DAZN emite un partido en abierto por jornada, pero no está confirmado que sea este; el resto es de pago en Movistar Plus+ / DAZN. Compruébalo en DAZN antes del partido.",links:[WATCH_LINKS.dazn,WATCH_LINKS.movistar]},
 {codes:["esp.2"],pattern:/Hypermotion/,access:"pago",label:"De pago",detail:"Movistar Plus+ / DAZN. Sin partido gratis confirmado.",links:[WATCH_LINKS.movistar,WATCH_LINKS.dazn]},
 {codes:["esp.copa_del_rey"],pattern:/Copa del Rey/,access:"comprobar",label:"Gratis por comprobar",detail:"Algunas rondas/partidos van por RTVE (La 1 / Teledeporte / RTVE Play) y otros de pago en Movistar Plus+; comprueba este partido concreto.",links:[WATCH_LINKS.rtve,WATCH_LINKS.movistar]},
 {codes:["esp.super_cup"],pattern:/Supercopa de España/,access:"comprobar",label:"Gratis por comprobar",detail:"El canal cambia según la edición (RTVE o Movistar Plus+); comprueba este partido concreto.",links:[WATCH_LINKS.rtve,WATCH_LINKS.movistar]},
 {codes:["esp.w.1"],pattern:/Liga F/,access:"comprobar",label:"Gratis por comprobar",detail:"DAZN tiene los derechos y suele abrir algún partido; no está confirmado que sea este. El resto, de pago en DAZN.",links:[WATCH_LINKS.dazn]},
 {codes:["uefa.champions","uefa.europa","uefa.europa.conf"],pattern:/Champions League$|Europa League|Conference League/,access:"pago",label:"De pago",detail:"En directo, Movistar Plus+. En UEFA.tv solo resúmenes, no el partido en directo.",links:[WATCH_LINKS.movistar,WATCH_LINKS.uefa]},
 {codes:["uefa.wchampions"],pattern:/Champions League femenina/,access:"comprobar",label:"Gratis por comprobar",detail:"DAZN / UEFA.tv según la ronda; comprueba este partido concreto.",links:[WATCH_LINKS.dazn,WATCH_LINKS.uefa]},
 {codes:["uefa.nations","uefa.euro","fifa.world"],pattern:/Nations League|Eurocopa|Mundial FIFA/,access:"comprobar",label:"Gratis por comprobar",detail:"Los partidos de España y los de interés general suelen ir por RTVE (La 1 / Teledeporte / RTVE Play); el resto puede ser de pago. Comprueba este partido concreto.",links:[WATCH_LINKS.rtve]},
 {codes:["eng.1","ita.1","ger.1","fra.1","ned.1","por.1","eng.2","ger.2","ita.2","fra.2","sco.1","bel.1","tur.1","usa.1","mex.1","bra.1","arg.1"],pattern:/Premier League|Serie A|Bundesliga|Ligue 1|Eredivisie|Primeira Liga|Championship|Serie B|Ligue 2|Premiership|Pro League|Süper Lig|MLS|Liga MX|Brasileirão|Liga Profesional/,access:"pago",label:"De pago",detail:"DAZN / Movistar Plus+ según la competición. Sin partido gratis confirmado en España.",links:[WATCH_LINKS.dazn,WATCH_LINKS.movistar]},
 {codes:["nba","euroleague","wnba"],pattern:/^NBA$|EuroLeague|WNBA/,access:"pago",label:"De pago",detail:"Movistar Plus+ / DAZN según la competición. Sin partido gratis confirmado.",links:[WATCH_LINKS.movistar,WATCH_LINKS.dazn]},
 {codes:[],pattern:/Fórmula 1|MotoGP|Moto2|Moto3|ATP Tour|WTA Tour/,access:"pago",label:"De pago",detail:"DAZN / Movistar Plus+ según la competición; Teledeporte puede emitir alguna sesión o torneo concreto, compruébalo en la Cartelera TV.",links:[WATCH_LINKS.dazn,WATCH_LINKS.movistar,WATCH_LINKS.rtve]}
];
const WATCH_ACCESS_LABEL={gratis:"Gratis confirmado en España",comprobar:"Gratis por comprobar",pago:"De pago en España","sin-datos":"Sin datos confirmados en España"};
function competitionCodeFor(event){
 if(event?.leagueCode)return event.leagueCode;
 const name=String(event?.competition||"");
 const football=FOOTBALL.find(([,label])=>label===name);if(football)return football[0];
 const basket=BASKETBALL.find(([,label])=>label===name);if(basket)return basket[0];
 return "";
}
function watchInfo(event){
 if(event?.freeConfirmed===true)return {known:true,access:"gratis",label:WATCH_ACCESS_LABEL.gratis,detail:String(event.freeDetail||"La fuente confirma emisión gratuita en España para este partido."),links:Array.isArray(event.freeLinks)?event.freeLinks.filter(l=>l&&isHttpUrl(l.url)):[],verified:WATCH_VERIFIED};
 const code=competitionCodeFor(event),name=String(event?.competition||"");
 const rule=WATCH_RULES.find(r=>(code&&r.codes.includes(code))||r.pattern.test(name));
 if(!rule)return {known:false,access:"sin-datos",label:WATCH_ACCESS_LABEL["sin-datos"],detail:"No consta un canal confirmado en España para esta competición; comprueba la guía oficial de la competición o la Cartelera TV (Teledeporte).",links:[],verified:WATCH_VERIFIED};
 return {known:true,access:rule.access,label:rule.label,detail:rule.detail,links:rule.links||[],verified:WATCH_VERIFIED};
}
function eventDayKey(event){const t=new Date(event?.date||"");return Number.isFinite(t.getTime())?dayISO(t):""}
function sortByDate(events){return [...(events||[])].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||""))||String(a.title||"").localeCompare(String(b.title||""),"es"))}
function todayMatches(events,now=new Date(),filter="todos"){
 const today=dayISO(now);
 return sortByDate((events||[]).filter(e=>e&&!e.error&&eventDayKey(e)===today)).filter(e=>{
  if(filter==="gratis")return watchInfo(e).access==="gratis";
  if(filter==="gratis-o-comprobar")return ["gratis","comprobar"].includes(watchInfo(e).access);
  return true;
 });
}
function yesterdayResults(events,now=new Date()){
 const yesterday=dayISO(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,12));
 const finished=(events||[]).filter(e=>e&&!e.error&&eventDayKey(e)&&eventDayKey(e)<dayISO(now)&&(statusLabel(e)==="Finalizado"||String(e.result||"").trim()));
 const yesterdayRows=sortByDate(finished.filter(e=>eventDayKey(e)===yesterday));
 if(yesterdayRows.length)return {day:yesterday,isYesterday:true,rows:yesterdayRows};
 if(!finished.length)return {day:yesterday,isYesterday:true,rows:[]};
 const lastDay=finished.map(eventDayKey).sort().at(-1);
 return {day:lastDay,isYesterday:false,rows:sortByDate(finished.filter(e=>eventDayKey(e)===lastDay))};
}
function groupByCompetition(rows){
 const groups=new Map();
 for(const row of rows||[]){const key=row.competition||"Competición sin indicar";if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row)}
 return [...groups.entries()].map(([competition,items])=>({competition,items}));
}
/* ---------- Grupos plegables de partidos (polish107) ----------
   Petición de Josemi: en la lista larga de partidos seguidos, una
   división que se esconde pulsando y se despliega pulsando de nuevo.
   Se aplica en «Hoy en TV deportes» y en los resultados de ayer
   (agrupados por competición, como ya estaba ayer) y en «Eventos y
   partidos» (agrupados por día, porque es una agenda de 30 días y
   agrupar por competición rompería el orden cronológico). Los grupos
   de un solo partido también son plegables, para que el gesto sea
   siempre el mismo. El estado vive SOLO en memoria de la sesión (un
   Set en este módulo): no se guarda en la configuración ni en disco,
   así que al cerrar y reabrir la app todo vuelve desplegado; dentro
   de la sesión, al refrescar datos o repintar la lista, un grupo
   plegado sigue plegado si el grupo sigue existiendo (la clave es
   ámbito + competición o día, no la posición). Plegar/desplegar se
   hace en el sitio (hidden + aria-expanded) sin repintar la sección,
   para no perder el desplazamiento ni el foco. */
const collapsedSportsGroups=new Set();
const sportsGroupKey=(scope,id)=>String(scope)+"|"+String(id);
function isSportsGroupCollapsed(scope,id){return collapsedSportsGroups.has(sportsGroupKey(scope,id))}
function setSportsGroupCollapsed(scope,id,collapsed){
 const key=sportsGroupKey(scope,id);
 if(collapsed)collapsedSportsGroups.add(key);else collapsedSportsGroups.delete(key);
 return collapsedSportsGroups.has(key);
}
function toggleSportsGroup(scope,id){return setSportsGroupCollapsed(scope,id,!isSportsGroupCollapsed(scope,id))}
function sportsGroupDomId(scope,id){
 const raw=sportsGroupKey(scope,id);
 let hash=5381;for(let i=0;i<raw.length;i++)hash=((hash<<5)+hash+raw.charCodeAt(i))>>>0;
 const slug=raw.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,48);
 return "sportsGroup-"+(slug||"grupo")+"-"+hash.toString(36);
}
function groupByDay(rows,now=new Date()){
 const groups=new Map();
 for(const row of rows||[]){
  const day=eventDayKey(row),key=day||"sin-fecha";
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(row);
 }
 const today=dayISO(now),tomorrow=dayISO(new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,12)),yesterday=dayISO(new Date(now.getFullYear(),now.getMonth(),now.getDate()-1,12));
 return [...groups.entries()].map(([day,items])=>{
  if(day==="sin-fecha")return {id:"dia:sin-fecha",label:"Sin fecha confirmada",items};
  const text=new Date(day+"T12:00:00").toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"});
  const prefix=day===today?"Hoy · ":day===tomorrow?"Mañana · ":day===yesterday?"Ayer · ":"";
  return {id:"dia:"+day,label:prefix+text.charAt(0).toUpperCase()+text.slice(1),items};
 });
}
function collapsibleGroupsHTML(scope,groups,settings,options={}){
 const list=(groups||[]).filter(g=>g&&g.items?.length);
 if(!list.length)return "";
 const heading=/^h[3-6]$/.test(options.heading||"")?options.heading:"h4";
 const [singular,plural]=options.noun||["partido","partidos"];
 const allCollapsed=list.every(g=>isSportsGroupCollapsed(scope,g.id));
 const toolbar=list.length>1?'<div class="sports-groups-toolbar"><button type="button" class="sports-groups-all" data-sports-groups-all="'+safe(scope)+'">'+(allCollapsed?"Desplegar todo":"Plegar todo")+'</button></div>':"";
 return toolbar+list.map(group=>{
  const collapsed=isSportsGroupCollapsed(scope,group.id),bodyId=sportsGroupDomId(scope,group.id),count=group.items.length;
  return '<section class="sports-group"><'+heading+' class="sports-group-head-wrap"><button type="button" class="sports-group-head'+(collapsed?" is-collapsed":"")+'" data-sports-group-toggle="'+safe(sportsGroupKey(scope,group.id))+'" data-sports-group-scope="'+safe(scope)+'" data-sports-group-id="'+safe(group.id)+'" aria-expanded="'+String(!collapsed)+'" aria-controls="'+bodyId+'"><span class="sports-group-chevron" aria-hidden="true">'+(collapsed?"▸":"▾")+'</span><span class="sports-group-label">'+safe(group.label)+'</span><span class="sports-group-count">'+count+" "+(count===1?singular:plural)+'</span></button></'+heading+'><div class="sports-group-body" id="'+bodyId+'"'+(collapsed?" hidden":"")+'>'+group.items.map(e=>eventCard(e,settings)).join("")+'</div></section>';
 }).join("");
}
function competitionGroupsHTML(scope,rows,settings,heading){
 return collapsibleGroupsHTML(scope,groupByCompetition(rows).map(g=>({id:"comp:"+g.competition,label:g.competition,items:g.items})),settings,{heading:heading||"h4",noun:["partido","partidos"]});
}
function agendaGroupsHTML(rows,settings){
 return collapsibleGroupsHTML("agenda",groupByDay(rows),settings,{heading:"h4",noun:["evento","eventos"]});
}
function applySportsGroupState(root,button,collapsed){
 if(!button)return;
 if(typeof button.setAttribute==="function")button.setAttribute("aria-expanded",String(!collapsed));
 button.classList?.toggle?.("is-collapsed",collapsed);
 const chevron=typeof button.querySelector==="function"?button.querySelector(".sports-group-chevron"):null;
 if(chevron)chevron.textContent=collapsed?"▸":"▾";
 const bodyId=typeof button.getAttribute==="function"?button.getAttribute("aria-controls"):null;
 const body=bodyId&&root&&typeof root.querySelector==="function"?root.querySelector("#"+bodyId):null;
 if(body)body.hidden=collapsed;
}
function countdownText(date,now=new Date()){
 const t=new Date(date||"").getTime();if(!Number.isFinite(t))return "Fecha por confirmar";
 const diff=t-now.getTime();
 if(diff<=-3*3600000)return "Ya debería haber terminado";
 if(diff<0)return "En directo o recién empezado";
 const minutes=Math.round(diff/60000);
 if(minutes<60)return "Empieza en "+Math.max(1,minutes)+" min";
 const hours=Math.floor(minutes/60),rest=minutes%60;
 if(hours<24)return "Empieza en "+hours+" h"+(rest?" "+rest+" min":"");
 const days=Math.floor(hours/24),restHours=hours%24;
 return "Empieza en "+days+(days===1?" día":" días")+(restHours?" y "+restHours+" h":"");
}
function nextFavoriteMatches(events,settings,now=new Date(),limit=5){
 const teams=favFor(settings,"favoriteTeams"),comps=favFor(settings,"favoriteCompetitions");
 if(!teams.length&&!comps.length)return [];
 return sortByDate((events||[]).filter(e=>e&&!e.error&&e.date&&new Date(e.date).getTime()>=now.getTime()-3*3600000&&(teams.includes(e.home)||teams.includes(e.away)||comps.includes(e.competition)))).slice(0,limit);
}
function manualAsEvent(record){
 if(!record)return null;
 const date=record.date?String(record.date)+(record.time?"T"+String(record.time).slice(0,5)+":00":"T12:00:00"):"";
 return {id:"manual-"+record.id,title:record.title||[record.homeTeam,record.awayTeam].filter(Boolean).join(" vs ")||"Evento",home:record.homeTeam||"",away:record.awayTeam||"",date,status:record.status||"Guardado",result:record.result||"",competition:record.competition||record.sport||"",venue:record.venue||"",city:"",source:"Guardado por ti",leagueCode:""};
}
function allKnownEvents(settings,manual){
 const rows=[];
 const push=list=>{for(const e of list||[])if(e&&e.id)rows.push(e)};
 push(settings?.todayCache?.events);
 for(const entry of Object.values(settings?.cache||{}))push(entry?.events);
 push((manual||[]).map(manualAsEvent));
 return [...new Map(rows.map(e=>[e.id,e])).values()];
}
function findKnownEvent(id){
 return allKnownEvents(mountedSettings,manualRecords).find(e=>e.id===id)||null;
}
function icsEscape(value){return String(value??"").replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,").replace(/\r?\n/g,"\\n")}
function icsUtc(date){return new Date(date).toISOString().replace(/[-:]/g,"").replace(/\.\d{3}/,"")}
function buildMatchIcs(event,now=new Date()){
 const start=new Date(event?.date||"");
 if(!Number.isFinite(start.getTime()))return "";
 const end=new Date(start.getTime()+2*3600000),watch=watchInfo(event);
 const description=[event.competition||"",watch.known?"Dónde verlo en España: "+watch.label+". "+watch.detail:"Dónde verlo: sin datos confirmados en España.","Duración estimada de 2 horas; la hora oficial puede cambiar, contrástala con la fuente."].filter(Boolean).join("\n");
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Mi Todo//ES","CALSCALE:GREGORIAN","METHOD:PUBLISH","BEGIN:VEVENT","UID:"+icsEscape(event.id||start.getTime())+"@mi-todo","DTSTAMP:"+icsUtc(now),"DTSTART:"+icsUtc(start),"DTEND:"+icsUtc(end),"SUMMARY:"+icsEscape(event.title||"Partido"),"DESCRIPTION:"+icsEscape(description)];
 const location=[event.venue,event.city].filter(Boolean).join(", ");
 if(location)lines.push("LOCATION:"+icsEscape(location));
 lines.push("BEGIN:VALARM","ACTION:DISPLAY","DESCRIPTION:"+icsEscape(event.title||"Partido"),"TRIGGER:-PT30M","END:VALARM","END:VEVENT","END:VCALENDAR");
 return lines.join("\r\n");
}
function matchWhatsAppText(event){
 const watch=watchInfo(event),when=event?.date?new Date(event.date).toLocaleString("es-ES",{weekday:"long",day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"}):"fecha por confirmar";
 const lines=["⚽ "+(event?.title||"Partido")];
 if(event?.competition)lines.push(event.competition);
 lines.push("🗓️ "+when);
 if(event?.result)lines.push("Resultado: "+event.result);
 lines.push("📺 Dónde verlo en España: "+watch.label+". "+watch.detail);
 const place=[event?.venue,event?.city].filter(Boolean).join(" · ");
 if(place)lines.push("🏟️ "+place);
 return lines.join("\n");
}
function todayPanel(settings,manual){
 const events=allKnownEvents(settings,manual),now=new Date();
 const rows=todayMatches(events,now,current.todayFilter),allToday=todayMatches(events,now,"todos");
 const yesterday=yesterdayResults(events,now);
 const countdown=nextFavoriteMatches(events,settings,now,5);
 const cache=settings?.todayCache;
 const filters=[["todos","Todos"],["gratis","Solo gratis confirmado"],["gratis-o-comprobar","Gratis o por comprobar"]];
 const emptyToday=current.todayFilter==="gratis"
  ? '<div class="empty"><b>Sin partidos gratis confirmados hoy</b>Ningún partido de hoy consta como gratis confirmado en España. El partido en abierto de DAZN en LaLiga no se marca como confirmado para un partido concreto: usa «Gratis o por comprobar» para ver los que debes comprobar.</div>'
  : '<div class="empty"><b>Sin partidos para este filtro</b>Hoy no hay partidos de las 8 competiciones destacadas en los datos guardados, o ninguno pasa el filtro. Pulsa «↻ Actualizar hoy y ayer».</div>';
 return '<section class="card sports-today"><div class="sports-results-head"><div><h3>📺 Hoy en TV deportes</h3><p class="muted">Partidos de hoy por hora y resultados de ayer · 8 competiciones destacadas · dónde verlo en España verificado el '+WATCH_VERIFIED+'</p></div><button class="btn secondary" data-today-refresh>↻ Actualizar hoy y ayer</button></div>'
 +(countdown.length?'<div class="sports-countdown"><b>⏳ Cuenta atrás de tus favoritos</b>'+countdown.map(e=>'<div class="sports-countdown-row"><span><b>'+safe(e.title)+'</b><small>'+safe([formatDate(e.date),e.competition].filter(Boolean).join(" · "))+'</small></span><span class="pill">'+safe(countdownText(e.date,now))+'</span></div>').join("")+'</div>':'<p class="muted sports-today-note">Marca equipos o competiciones con ♡ en cualquier partido y aquí verás la cuenta atrás de sus próximos partidos.</p>')
 +'<div class="sports-status-filters">'+filters.map(([id,label])=>'<button class="sports-status-filter '+(current.todayFilter===id?"active":"")+'" data-today-filter="'+id+'">'+label+'</button>').join("")+'<span class="pill">'+rows.length+' de '+allToday.length+' hoy</span></div>'
 +'<div id="sportsTodayStatus" class="sports-live-status">'+(cache?.fetchedAt?"Datos de hoy y ayer actualizados: "+safe(new Date(cache.fetchedAt).toLocaleString("es-ES"))+(cache.errors?.length?". No respondieron: "+safe(cache.errors.join(", "))+". Se muestra lo demás y la caché anterior.":"")+safe(clockSuspectNote(cache.fetchedAt)):"Mostrando la caché de Deportes. Pulsa «↻ Actualizar hoy y ayer» para traer también los resultados de ayer.")+'</div>'
 +'<div id="sportsTodayList">'+(rows.length?competitionGroupsHTML("hoy",rows,settings):emptyToday)+'</div>'
 +'<h4 class="sports-today-comp">'+(yesterday.isYesterday?"Resultados de ayer":"Última jornada con resultados ("+safe(new Date(yesterday.day+"T12:00:00").toLocaleDateString("es-ES",{weekday:"long",day:"numeric",month:"long"}))+")")+'</h4>'
 +(yesterday.rows.length?competitionGroupsHTML("ayer:"+yesterday.day,yesterday.rows,settings,"h5"):'<div class="empty"><b>Sin resultados de ayer guardados</b>Pulsa «↻ Actualizar hoy y ayer». Si ayer no hubo partidos de las competiciones destacadas, se dirá aquí sin inventar resultados.</div>')
 +'<p class="muted sports-today-note">Cobertura: LaLiga, Premier League, Serie A, Bundesliga, Ligue 1, Champions, Europa y Conference (ESPN, fuente no oficial). Otras competiciones siguen en «Eventos y partidos» cambiando la competición. Teledeporte está en la Cartelera TV. Una PWA no puede escribir directamente en Apple Calendar: el botón .ics genera el archivo para que lo añadas tú.</p></section>';
}
let todayGeneration=0;
async function refreshToday(force){
 const root=mountedRoot;if(!root)return;
 const existing=mountedSettings.todayCache;
 if(existing?.fetchedAt&&!force&&isCacheFresh(existing.fetchedAt,30*60*1000))return;
 const generation=++todayGeneration,status=root.querySelector("#sportsTodayStatus");
 if(status)status.textContent="Consultando partidos de hoy y resultados de ayer en ESPN…";
 const leagueNames=new Map(FOOTBALL),months=monthsInWindow(-1).filter(m=>m<=monthKey(localDate(0)));
 const tasks=FEATURED_FOOTBALL.flatMap(id=>months.map(month=>({id,name:leagueNames.get(id)||id,month})));
 const rows=[],failed=new Set();let cursor=0;
 const workers=Array.from({length:4},async()=>{
  while(cursor<tasks.length){
   const task=tasks[cursor++];
   try{
    const json=await fetchJSON("https://site.api.espn.com/apis/site/v2/sports/soccer/"+task.id+"/scoreboard?dates="+task.month+"&limit=1000");
    if(!json||!Array.isArray(json.events))throw new Error("Respuesta ESPN no válida");
    for(const ev of json.events)if(ev?.id)rows.push(normalizeESPN(ev,task.name,task.id));
   }catch(error){failed.add(task.name)}
  }
 });
 await Promise.all(workers);
 if(generation!==todayGeneration||root!==mountedRoot)return;
 const from=dayISO(localDate(-1)),to=dayISO(localDate(14));
 const events=sortByDate([...new Map(rows.map(e=>[e.id,e])).values()].filter(e=>{const d=eventDayKey(e);return d>=from&&d<=to})).slice(0,250);
 if(!events.length&&failed.size){
  if(status)status.textContent=(existing?.events?.length?"No se pudo actualizar hoy y ayer. Se conservan los últimos datos guardados ("+new Date(existing.fetchedAt).toLocaleString("es-ES")+").":"No se pudo consultar hoy y ayer en ESPN. Comprueba tu conexión y pulsa «↻ Actualizar hoy y ayer».")+" No respondieron: "+[...failed].join(", ")+"."+clockSuspectNote(existing?.fetchedAt);
  return;
 }
 mountedSettings={...mountedSettings,todayCache:{fetchedAt:new Date().toISOString(),events,errors:[...failed]}};
 try{await saveSettings()}catch(error){
  if(status)status.textContent="Se consultaron hoy y ayer, pero no se pudieron guardar en este dispositivo: "+((error&&error.message)||"error desconocido")+". Se muestran ahora, pero pueden no estar al reabrir Deportes.";
 }
 if(generation!==todayGeneration||root!==mountedRoot)return;
 redraw();
 const nextStatus=mountedRoot.querySelector("#sportsTodayStatus");
 if(nextStatus)nextStatus.textContent="Hoy y ayer actualizados: "+new Date().toLocaleString("es-ES")+(failed.size?". No respondieron: "+[...failed].join(", ")+"; el resto sí se muestra.":". Todas las competiciones destacadas respondieron.");
}
function setTodayStatus(message,event){
 const manual=String(event?.id||"").startsWith("manual-");
 const status=mountedRoot?.querySelector(manual?"#sportsManualStatus":"#sportsTodayStatus")
  ||mountedRoot?.querySelector("#sportsManualStatus")
  ||mountedRoot?.querySelector("#sportsTodayStatus")
  ||mountedRoot?.querySelector("#sportsLiveStatus");
 if(status)status.textContent=message;
}
function guardSportsAction(promise,selector,message){
 return Promise.resolve(promise).catch(error=>{
  const status=mountedRoot?.querySelector(selector)||mountedRoot?.querySelector("#sportsLiveStatus");
  const text=message+" ("+((error&&error.message)||"error desconocido")+")";
  if(status)status.textContent=text;
  if(typeof console!=="undefined"&&console.error)console.error("Deportes:",error);
 });
}
async function shareMatchIcs(event){
 try{
 if(mountedDeps.confirmPlainExport&&!(await mountedDeps.confirmPlainExport("el archivo .ics de este partido"))){setTodayStatus("Exportación cancelada. No se ha generado ningún archivo.",event);return}
 const ics=buildMatchIcs(event);
 if(!ics){setTodayStatus("Este partido no tiene fecha confirmada, así que no se puede crear el archivo .ics.",event);return}
 const filename="mi-todo-partido-"+String(event.title||"partido").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,40)+".ics";
 const blob=new Blob([ics],{type:"text/calendar;charset=utf-8"});
 try{
  const file=new File([blob],filename,{type:"text/calendar"});
  if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:event.title});setTodayStatus("Archivo .ics generado: elige Calendario en la hoja de compartir para añadirlo. Una PWA no puede escribir directamente en Apple Calendar.",event);return}
 }catch(error){if(error&&error.name==="AbortError"){setTodayStatus("Compartir cancelado. No se ha añadido nada a Calendario.",event);return}}
 const url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
 setTodayStatus("Archivo .ics generado: ábrelo desde Archivos para añadirlo a Apple Calendar. Una PWA no puede escribir directamente en Calendario.",event);
 }catch(error){
  setTodayStatus("No se ha podido generar el archivo .ics: "+((error&&error.message)||"error desconocido")+". Inténtalo de nuevo.",event);
 }
}
async function shareMatchWhatsApp(event){
 try{
  const share=window.MiDiaWhatsAppShare;
  if(!share||typeof share.openWhatsAppShare!=="function"){setTodayStatus("No se ha podido cargar el módulo de WhatsApp. Recarga la app e inténtalo de nuevo.",event);return}
  await share.openWhatsAppShare(matchWhatsAppText(event));
 }catch(error){
  setTodayStatus("No se ha podido abrir WhatsApp: "+((error&&error.message)||"error desconocido")+". Inténtalo de nuevo.",event);
 }
}
/* Clasificaciones ampliadas: 20 competiciones por ESPN (no oficial,
   mismo origen que partidos y goleadores); las 5 originales conservan
   TheSportsDB como respaldo si ESPN no responde. Caché local de 6 h. */
const STANDING_LEAGUES=[
 {id:"esp.1",name:"LaLiga · España",tsdb:"4335"},{id:"esp.2",name:"LaLiga Hypermotion · España"},
 {id:"eng.1",name:"Premier League · Inglaterra",tsdb:"4328"},{id:"eng.2",name:"Championship · Inglaterra"},
 {id:"ita.1",name:"Serie A · Italia",tsdb:"4332"},{id:"ger.1",name:"Bundesliga · Alemania",tsdb:"4331"},
 {id:"fra.1",name:"Ligue 1 · Francia",tsdb:"4334"},{id:"ned.1",name:"Eredivisie · Países Bajos"},
 {id:"por.1",name:"Primeira Liga · Portugal"},{id:"sco.1",name:"Premiership · Escocia"},
 {id:"bel.1",name:"Pro League · Bélgica"},{id:"tur.1",name:"Süper Lig · Turquía"},
 {id:"esp.w.1",name:"Liga F · España"},{id:"uefa.champions",name:"Champions League"},
 {id:"uefa.europa",name:"Europa League"},{id:"uefa.europa.conf",name:"Conference League"},
 {id:"usa.1",name:"MLS · Estados Unidos"},{id:"mex.1",name:"Liga MX · México"},
 {id:"bra.1",name:"Brasileirão · Brasil"},{id:"arg.1",name:"Liga Profesional · Argentina"}
];
const STANDINGS_CACHE_MS=6*3600000;
function standingsCacheFor(settings,selected){
 return settings?.standingsCache?.[selected.id]||(selected.tsdb?settings?.standingsCache?.[selected.tsdb]:null)||null;
}
/* La pill junto al selector refleja siempre el estado real de la liga
   visible: «Sin descargar» solo si no hay ninguna fila guardada para
   ella; con tabla, temporada y fecha/hora de la última descarga. Se
   repinta en el render inicial, tras descargar, tras un fallo que
   conserva la tabla anterior y al cambiar de liga. */
function standingsHasRows(entry){
 const tables=[entry?.table,...(Array.isArray(entry?.groups)?entry.groups:[]).map(g=>g?.table)];
 return tables.some(t=>Array.isArray(t)&&t.some(r=>r&&typeof r==="object"&&String(r.strTeam||"").trim()));
}
function standingsPillText(entry){
 if(!standingsHasRows(entry))return "Sin descargar";
 const season=String(entry.season??"").trim();
 const label=!season?"Temporada actual":/^temporada\b/i.test(season)?season:"Temporada "+season;
 const fetchedAt=entry.fetchedAt?new Date(entry.fetchedAt):null;
 return fetchedAt&&Number.isFinite(fetchedAt.getTime())?label+" · actualizado "+fetchedAt.toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):label;
}
function updateStandingsPill(root,entry){
 const pill=root?.querySelector("#sportsStandingsPill");
 if(pill)pill.textContent=standingsPillText(entry);
}
function parseEspnStandings(json){
 const groups=[];
 const statValue=(entry,names)=>{const stat=(entry.stats||[]).find(x=>names.includes(x.name)||names.includes(x.abbreviation));return stat?(stat.displayValue??stat.value??""):""};
 const rowsFrom=entries=>(entries||[]).filter(e=>e&&String(e.team?.displayName||e.team?.name||"").trim()).map((e,index)=>({
  intRank:statValue(e,["rank"])||index+1,strTeam:e.team.displayName||e.team.name,
  strBadge:(e.team.logos||[]).find(l=>isHttpUrl(l?.href))?.href||"",
  intPlayed:statValue(e,["gamesPlayed","GP"]),intWin:statValue(e,["wins","W"]),
  intDraw:statValue(e,["ties","draws","D"]),intLoss:statValue(e,["losses","L"]),
  intGoalDifference:statValue(e,["pointDifferential","goalDifferential","GD"]),
  intPoints:statValue(e,["points","P","PTS"])
 })).sort((a,b)=>(Number(a.intRank)||999)-(Number(b.intRank)||999));
 const walk=node=>{
  if(!node||typeof node!=="object")return;
  const entries=node.standings?.entries;
  if(Array.isArray(entries)&&entries.length){const table=rowsFrom(entries);if(table.length)groups.push({name:String(node.name||node.abbreviation||""),table})}
  for(const child of node.children||[])walk(child);
 };
 walk(json);
 if(!groups.length&&Array.isArray(json?.standings?.entries)){const table=rowsFrom(json.standings.entries);if(table.length)groups.push({name:"",table})}
 const season=json?.season?.displayName||json?.season?.year||json?.children?.[0]?.season?.displayName||"Temporada comunicada por la fuente";
 return {season:String(season),groups,table:groups.length===1?groups[0].table:[]};
}
function displayStandingValue(value){return value===null||value===undefined||value===""?"—":String(value)}
function standingsTableHTML(entry){
 const groups=(entry?.groups?.length?entry.groups:[{name:"",table:entry?.table||[]}]).map(g=>({name:g.name||"",rows:(g.table||[]).filter(r=>r&&typeof r==="object"&&String(r.strTeam||"").trim()).sort((a,b)=>(Number(a.intRank)||999)-(Number(b.intRank)||999))})).filter(g=>g.rows.length);
 if(!groups.length)return '<div class="empty">Todavía no hay clasificación guardada. Pulsa «Consultar clasificación» para descargarla.</div>';
 return groups.map(group=>(group.name&&groups.length>1?'<h4 class="sports-today-comp">'+safe(group.name)+'</h4>':"")+standingsGroupHTML(group.rows)).join("")+'<p class="sports-table-updated">'+safe(entry.source||"TheSportsDB")+' · '+safe(entry.fetchedAt?new Date(entry.fetchedAt).toLocaleString("es-ES"):"")+'</p>';
}
function standingsGroupHTML(rows){
 return '<div class="sports-table-wrap"><table class="sports-table"><thead><tr><th>#</th><th>Equipo</th><th>PJ</th><th>G</th><th>E</th><th>P</th><th>DG</th><th>Pts</th></tr></thead><tbody>'+rows.map(r=>'<tr><td>'+safe(displayStandingValue(r.intRank))+'</td><td><span class="sports-table-team">'+(isHttpUrl(r.strBadge)?'<img src="'+safe(r.strBadge)+'" alt="" loading="lazy">':"")+'<b>'+safe(r.strTeam||"—")+'</b></span></td><td>'+safe(displayStandingValue(r.intPlayed))+'</td><td>'+safe(displayStandingValue(r.intWin))+'</td><td>'+safe(displayStandingValue(r.intDraw))+'</td><td>'+safe(displayStandingValue(r.intLoss))+'</td><td>'+safe(displayStandingValue(r.intGoalDifference))+'</td><td><b>'+safe(displayStandingValue(r.intPoints))+'</b></td></tr>').join("")+'</tbody></table></div>';
}
function standingsPanel(settings){
 const selected=STANDING_LEAGUES.find(x=>x.id===current.standingsLeague)||STANDING_LEAGUES[0],cache=standingsCacheFor(settings,selected),hasRows=standingsHasRows(cache);
 const age=cacheAgeMs(cache?.fetchedAt);
 return '<section class="card sports-standings"><div class="sports-results-head"><div><h3>Clasificación</h3><p class="muted">20 competiciones · ESPN (no oficial), con TheSportsDB de respaldo en las 5 ligas originales · caché de 6 horas</p></div><button class="btn secondary" data-standings-refresh>↻ Consultar clasificación</button></div><div class="sports-standings-controls"><label for="sportsStandingsLeague">Liga</label><select id="sportsStandingsLeague">'+STANDING_LEAGUES.map(x=>'<option value="'+x.id+'" '+(selected.id===x.id?"selected":"")+'>'+safe(x.name)+'</option>').join("")+'</select><span class="pill" id="sportsStandingsPill">'+safe(standingsPillText(cache))+'</span></div><div id="sportsStandingsStatus" class="sports-live-status">'+(hasRows?(clockSuspectCache(cache.fetchedAt)?"Mostrando la última clasificación guardada."+clockSuspectNote(cache.fetchedAt):age>STANDINGS_CACHE_MS?"La tabla guardada tiene más de 6 horas y puede estar desactualizada.":"Mostrando la última clasificación guardada."):"La clasificación se consulta solo cuando la solicitas; si la fuente no publica tabla para una competición, se dirá sin inventar datos.")+'</div><div id="sportsStandingsContent">'+standingsTableHTML(cache)+'</div></section>';
}
async function refreshStandings(force){
 const root=mountedRoot;if(!root)return;
 const selected=STANDING_LEAGUES.find(x=>x.id===current.standingsLeague)||STANDING_LEAGUES[0],status=root.querySelector("#sportsStandingsStatus"),content=root.querySelector("#sportsStandingsContent"),existing=standingsCacheFor(mountedSettings,selected);
 const hasRows=standingsHasRows(existing);
 /* Si se cambia de liga mientras se descarga, el resultado se guarda en
    su caché pero no se pinta sobre la liga que se está viendo. */
 const stillSelected=()=>current.standingsLeague===selected.id;
 if(hasRows&&!force&&isCacheFresh(existing.fetchedAt,STANDINGS_CACHE_MS)){updateStandingsPill(root,existing);if(status)status.textContent="Mostrando la última clasificación guardada.";return}
 if(status)status.textContent="Consultando la clasificación de "+selected.name+" en ESPN…";
 let entry=null,espnError=null;
 try{
  const json=await fetchJSON("https://site.api.espn.com/apis/v2/sports/soccer/"+encodeURIComponent(selected.id)+"/standings",16000);
  const parsed=parseEspnStandings(json);
  if(!parsed.groups.length)throw new Error("ESPN no ha devuelto una clasificación válida para esta competición.");
  entry={fetchedAt:new Date().toISOString(),season:parsed.season,groups:parsed.groups,table:parsed.table.slice(0,30),source:"ESPN (fuente no oficial)"};
 }catch(error){espnError=error}
 if(!entry&&selected.tsdb){
  const today=dayISO(localDate()),quota=mountedSettings.standingsQuota||{date:today,count:0},used=quota.date===today?(Number(quota.count)||0):0;
  if(used<5){
   mountedSettings={...mountedSettings,standingsQuota:{date:today,count:used+1}};
   try{await saveSettings()}catch(error){if(status&&stillSelected())status.textContent="No se pudo guardar el contador del respaldo de TheSportsDB: "+((error&&error.message)||"error desconocido")+". Se sigue probando el respaldo."}
   if(status&&stillSelected())status.textContent="ESPN no ha respondido. Probando el respaldo de TheSportsDB…";
   try{
    const json=await fetchJSON("https://www.thesportsdb.com/api/v1/json/123/lookuptable.php?l="+selected.tsdb,16000),rawTable=Array.isArray(json?.table)?json.table:[];
    const seenTeams=new Set(),table=rawTable.filter(row=>{if(!row||typeof row!=="object"||!String(row.strTeam||"").trim())return false;const name=String(row.strTeam).trim().toLowerCase();if(seenTeams.has(name))return false;seenTeams.add(name);return true}).sort((a,b)=>(Number(a.intRank)||999)-(Number(b.intRank)||999));
    if(!table.length)throw new Error("TheSportsDB tampoco ha devuelto una clasificación válida.");
    entry={fetchedAt:new Date().toISOString(),season:table[0].strSeason||"Temporada comunicada por la fuente",table:table.slice(0,30),source:"TheSportsDB (respaldo)"};
   }catch(error){espnError=error}
  }else if(status&&stillSelected())status.textContent="ESPN no ha respondido y hoy ya se usó el límite prudente de 5 consultas al respaldo gratuito de TheSportsDB.";
 }
 if(entry){
  mountedSettings={...mountedSettings,standingsCache:{...(mountedSettings.standingsCache||{}),[selected.id]:entry}};
  let saved=true;try{await saveSettings()}catch(error){saved=false}
  if(stillSelected()){
   updateStandingsPill(root,entry);
   if(content)content.innerHTML=standingsTableHTML(entry);
   if(status)status.textContent=saved?"Clasificación actualizada correctamente ("+entry.source+").":"Clasificación consultada ("+entry.source+"), pero no se pudo guardar en este dispositivo; puede no estar al reabrir Deportes.";
  }
 }else if(stillSelected()){
  updateStandingsPill(root,existing);
  if(hasRows&&content)content.innerHTML=standingsTableHTML(existing);
  if(status)status.textContent=(hasRows?"No se pudo actualizar. Se conserva la última tabla guardada. ":"No se pudo consultar esta clasificación. ")+"Comprueba tu conexión y pulsa «↻ Consultar clasificación» para reintentarlo. No se han inventado datos.";
 }
}
/* ---------- Goleadores, asistencias y porterías a cero (punto 20) ----------
   Fuente: el mismo ESPN no oficial de los partidos. Se consulta primero
   /apis/site/v2/sports/soccer/{liga}/leaders y, si esa respuesta no trae
   ninguna de las tres tablas, /statistics de la misma liga. La respuesta
   esperada trae categorías (leaders.categories o equivalente) con nombre
   (p. ej. goals / assists / cleanSheets) y una lista leaders con
   athlete.displayName, team.displayName y value/displayValue. El parser
   acepta esas variantes de contenedor y clasifica la categoría por su
   nombre, excluyendo goles en contra, goles en propia puerta, paradas,
   etc. Si una categoría no viene, la tabla se declara no publicada por
   la fuente: nunca se rellena ni se calcula desde los partidos, porque
   las porterías a cero por jugador no se pueden deducir del marcador
   (no sabemos qué portero jugó ni cuánto). Caché local de 45 minutos
   por competición, guardada con el resto de la configuración cifrada;
   al abrir Deportes o cambiar de competición se refresca sola si la
   caché tiene más de 45 minutos, y el botón ↻ fuerza la consulta. */
const LEADERS_CACHE_MS=45*60*1000;
const LEADER_TABLES=[
 {key:"goals",title:"Goleadores",unit:"Goles",missing:"La fuente no publica la tabla de goleadores para esta competición."},
 {key:"assists",title:"Asistencias",unit:"Asistencias",missing:"La fuente no publica la tabla de asistencias para esta competición."},
 {key:"cleanSheets",title:"Porterías a cero",unit:"Porterías a cero",missing:"La fuente no publica porterías a cero para esta competición."}
];
let leadersGeneration=0;
function leadersUrls(league){
 const base="https://site.api.espn.com/apis/site/v2/sports/soccer/"+encodeURIComponent(league);
 return [base+"/leaders",base+"/statistics"];
}
function leadersCategories(json){
 if(!json||typeof json!=="object")return [];
 const candidates=[json.leaders?.categories,json.categories,json.stats?.categories,json.statistics?.categories,Array.isArray(json.leaders)?json.leaders:null,Array.isArray(json.stats)?json.stats:null];
 for(const list of candidates){if(Array.isArray(list)&&list.length)return list.filter(c=>c&&typeof c==="object")}
 return [];
}
function leaderTableKey(category){
 const label=String((category?.name||"")+" "+(category?.displayName||"")).toLowerCase();
 if(/clean ?sheets?|shutouts?|porter[ií]as a cero/.test(label))return "cleanSheets";
 if(String(category?.abbreviation||"").toUpperCase()==="CS")return "cleanSheets";
 if(/assists?|asistencias?/.test(label))return "assists";
 if(/against|conceded|allowed|own ?goals?|saved|saves|per ?game|per ?90|average|en contra|propia/.test(label))return null;
 if(/\bgoals?\b|goles|top ?scorers?|scorers?|goleadores/.test(label))return "goals";
 return null;
}
/* ESPN suele dar el displayValue compuesto en inglés («Matches: 16,
   Goals: 22»). Se traducen solo las etiquetas que van antes de los dos
   puntos, sin tocar las cifras (decimales con punto, miles con coma,
   porcentajes). Se aplica al parsear y también al pintar, para que una
   caché ya guardada con el texto en inglés se vea en español sin tener
   que esperar a que caduque; es idempotente sobre texto ya traducido. */
const LEADER_DISPLAY_ES_ENTRIES=[
 ["Matches","Partidos"],["Match","Partido"],["Games Played","Partidos jugados"],["Games","Partidos"],
 ["Appearances","Participaciones"],["Apps","Participaciones"],["Starts","Titularidades"],
 ["Minutes Played","Minutos jugados"],["Minutes","Minutos"],["Mins","Minutos"],
 ["Goals","Goles"],["Goal","Gol"],["Assists","Asistencias"],["Assist","Asistencia"],
 ["Clean Sheets","Porterías a cero"],["Clean Sheet","Portería a cero"],["Shutouts","Porterías a cero"],["Shutout","Portería a cero"],
 ["Saves","Paradas"],["Save Percentage","% de paradas"],["Save %","% de paradas"],
 ["Shots on Target","Tiros a puerta"],["Shots On Goal","Tiros a puerta"],["Total Shots","Tiros totales"],
 ["Blocked Shots","Tiros bloqueados"],["Shot Attempts","Tiros intentados"],["Goal Attempts","Tiros"],["Shots","Tiros"],["Shot","Tiro"],
 ["Yellow Cards","Tarjetas amarillas"],["Red Cards","Tarjetas rojas"],
 ["Fouls Committed","Faltas cometidas"],["Fouls Suffered","Faltas recibidas"],["Fouls Drawn","Faltas recibidas"],["Fouls Won","Faltas recibidas"],["Fouls","Faltas"],
 ["Offsides","Fueras de juego"],["Offside","Fuera de juego"],["Corner Kicks","Saques de esquina"],["Corners","Córneres"],
 ["Penalties Scored","Penaltis marcados"],["Penalties Saved","Penaltis parados"],["Penalties Missed","Penaltis fallados"],
 ["Penalty Kick Goals","Goles de penalti"],["Penalty Goals","Goles de penalti"],["Penalties","Penaltis"],
 ["Free Kick Goals","Goles de falta"],["Headed Goals","Goles de cabeza"],
 ["Own Goals","Goles en propia puerta"],["Own Goal","Gol en propia puerta"],
 ["Goals Against","Goles encajados"],["Goals Conceded","Goles encajados"],["Goals Allowed","Goles encajados"],["Conceded","Goles encajados"],
 ["Wins","Victorias"],["Draws","Empates"],["Ties","Empates"],["Losses","Derrotas"],["Points","Puntos"],
 ["Accurate Passes","Pases acertados"],["Key Passes","Pases clave"],["Pass Accuracy","Precisión de pase"],["Passes","Pases"],["Crosses","Centros"],
 ["Tackles","Entradas"],["Interceptions","Intercepciones"],["Clearances","Despejes"],["Blocks","Bloqueos"],["Recoveries","Recuperaciones"],
 ["Aerial Duels Won","Duelos aéreos ganados"],["Aerials Won","Duelos aéreos ganados"],["Ground Duels Won","Duelos por el suelo ganados"],["Duels Won","Duelos ganados"],
 ["Successful Dribbles","Regates completados"],["Dribbles","Regates"],["Chances Created","Ocasiones creadas"],
 ["Expected Goals","Goles esperados"],["Expected Assists","Asistencias esperadas"],
 ["Goals + Assists","Goles + asistencias"],["Goal Contributions","Participaciones en goles"],
 ["Goals Per Game","Goles por partido"],["Assists Per Game","Asistencias por partido"],
 ["Goals Per 90 Minutes","Goles por 90 minutos"],["Assists Per 90 Minutes","Asistencias por 90 minutos"],
 ["Touches","Toques"],["Possession Lost","Balones perdidos"],["Possession","Posesión"],["Rating","Valoración"],
 ["Substitutions","Sustituciones"],["Subbed In","Entró como suplente"],["Subbed Out","Sustituido"],["Handballs","Manos"],
 ["GP","Partidos jugados"],["GS","Titularidades"],["MIN","Minutos"],["CS","Porterías a cero"],["SOT","Tiros a puerta"],["YC","Tarjetas amarillas"],["RC","Tarjetas rojas"]
];
const LEADER_DISPLAY_ES=Object.fromEntries(LEADER_DISPLAY_ES_ENTRIES.map(([key,value])=>[key.toLowerCase(),value]));
const LEADER_DISPLAY_RE=new RegExp("\\b("+LEADER_DISPLAY_ES_ENTRIES.map(([key])=>key).sort((a,b)=>b.length-a.length).map(key=>key.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).join("|")+")(\\s*:)","gi");
function translateLeaderDisplay(value){
 if(value===null||value===undefined)return "";
 return String(value).replace(LEADER_DISPLAY_RE,(match,key,colon)=>LEADER_DISPLAY_ES[key.toLowerCase()]+colon);
}
function leaderRow(entry){
 if(!entry||typeof entry!=="object")return null;
 const athlete=entry.athlete||entry.player||{};
 const player=String(athlete.displayName||athlete.fullName||athlete.shortName||athlete.name||entry.playerName||"").trim();
 const teamObj=entry.team||athlete.team||{};
 const team=String(teamObj.displayName||teamObj.name||teamObj.shortDisplayName||teamObj.abbreviation||teamObj.location||entry.teamName||"").trim();
 const rawValue=entry.value!==null&&entry.value!==undefined?entry.value:entry.displayValue;
 let value=typeof rawValue==="number"?rawValue:parseFloat(String(rawValue??"").replace(",","."));
 if(!Number.isFinite(value)&&typeof rawValue==="string"){
  /* Sin value numérico, la cifra principal del compuesto («Matches: 16,
     Goals: 22») es la de goles/asistencias/porterías a cero; si no viene
     ninguna de esas etiquetas, la última cifra del texto. */
  const main=rawValue.match(/(?:goals?|assists?|clean sheets?|shutouts?)\s*:\s*(-?\d+(?:\.\d+)?)/i),numbers=rawValue.match(/-?\d+(?:\.\d+)?/g),picked=main?main[1]:(numbers?numbers[numbers.length-1]:null);
  if(picked!==null)value=parseFloat(picked);
 }
 if(!player||!Number.isFinite(value))return null;
 const display=translateLeaderDisplay(String(entry.displayValue??value).trim()||String(value));
 return {player,team,value,display};
}
function parseLeaders(json){
 const tables={goals:[],assists:[],cleanSheets:[]};
 for(const category of leadersCategories(json)){
  const key=leaderTableKey(category);if(!key||tables[key].length)continue;
  const entries=category.leaders||category.athletes||category.entries||category.players||[];
  if(!Array.isArray(entries))continue;
  const seen=new Set(),rows=[];
  for(const entry of entries){
   const row=leaderRow(entry);if(!row)continue;
   const id=(row.player+"|"+row.team).toLowerCase();if(seen.has(id))continue;
   seen.add(id);rows.push(row);
  }
  rows.sort((a,b)=>b.value-a.value||a.player.localeCompare(b.player,"es"));
  tables[key]=rows.slice(0,20);
 }
 return tables;
}
function leadersTablesEmpty(tables){return !tables||LEADER_TABLES.every(t=>!(tables[t.key]||[]).length)}
function mergeLeaderTables(first,second){
 const merged={};
 for(const t of LEADER_TABLES)merged[t.key]=(first?.[t.key]?.length?first[t.key]:(second?.[t.key]||[]));
 return merged;
}
async function fetchLeaders(league){
 let tables=null,lastError=null,answered=false;
 for(const url of leadersUrls(league)){
  try{
   const json=await fetchJSON(url,14000);
   answered=true;
   tables=mergeLeaderTables(tables,parseLeaders(json));
   if(!leadersTablesEmpty(tables)&&LEADER_TABLES.every(t=>tables[t.key].length))break;
   if(!leadersTablesEmpty(tables)&&url.endsWith("/statistics"))break;
  }catch(error){lastError=error}
 }
 if(!answered)throw new Error("No se pudo conectar con ESPN para consultar goleadores, asistencias y porterías a cero. Comprueba tu conexión y pulsa «↻ Actualizar» para reintentarlo.");
 return tables||{goals:[],assists:[],cleanSheets:[]};
}
function isLeadersCacheFresh(entry,now=Date.now()){
 return isCacheFresh(entry?.fetchedAt,LEADERS_CACHE_MS,now);
}
/* Respuesta 200 con tablas vacías (auditoría 4, E-3): antes se
   guardaba la tabla vacía con fecha nueva y se perdía la última
   buena, al contrario que en clasificaciones. Ahora, si la fuente
   responde sin ninguna tabla y había una buena, se conserva esa con
   su fecha y se declara; si solo faltan algunas tablas, esas se
   conservan de la anterior y quedan marcadas en conservedTables
   para declararlo en pantalla con su fecha. */
function leadersEntryDecision(existing,tables,league,nowIso){
 const hasExisting=existing&&!leadersTablesEmpty(existing.tables);
 if(leadersTablesEmpty(tables)&&hasExisting){
  return {keepExisting:true,entry:existing,conservedTables:LEADER_TABLES.map(t=>t.key),emptyResponse:true};
 }
 const merged=hasExisting?mergeLeaderTables(tables,existing.tables):tables;
 const conservedTables=hasExisting
  ? LEADER_TABLES.filter(t=>!(tables?.[t.key]?.length)&&existing.tables[t.key]?.length).map(t=>t.key)
  : [];
 const entry={fetchedAt:nowIso,league,tables:merged};
 if(conservedTables.length){entry.conservedTables=conservedTables;entry.conservedAt=existing.fetchedAt}
 return {keepExisting:false,entry,conservedTables,emptyResponse:leadersTablesEmpty(tables)};
}
function conservedTablesNote(entry){
 if(!entry?.conservedTables?.length)return "";
 const titles=entry.conservedTables.map(key=>LEADER_TABLES.find(t=>t.key===key)?.title||key).join(", ");
 return "La fuente no ha devuelto "+titles+" en esta consulta: se conserva la tabla anterior"+
  (entry.conservedAt?" del "+new Date(entry.conservedAt).toLocaleString("es-ES"):"")+".";
}
function leadersTableHTML(table,rows){
 if(!rows?.length)return '<div class="sports-leaders-table-card"><h4>'+safe(table.title)+'</h4><p class="sports-leaders-missing">'+safe(table.missing)+'</p></div>';
 return '<div class="sports-leaders-table-card"><h4>'+safe(table.title)+'</h4><div class="sports-leaders-table-wrap"><table class="sports-leaders-table"><thead><tr><th>#</th><th>Jugador</th><th>Equipo</th><th>'+safe(table.unit)+'</th></tr></thead><tbody>'+rows.map((row,index)=>'<tr><td>'+(index+1)+'</td><td><b>'+safe(row.player)+'</b></td><td>'+safe(row.team||"—")+'</td><td><b>'+safe(translateLeaderDisplay(row.display||(row.value??"")))+'</b></td></tr>').join("")+'</tbody></table></div></div>';
}
function leadersContentHTML(entry){
 if(!entry)return '<div class="empty"><b>Todavía no hay tablas guardadas</b>Pulsa «↻ Actualizar» para consultar goleadores, asistencias y porterías a cero de esta competición.</div>';
 const tables=entry.tables||{};
 if(leadersTablesEmpty(tables))return '<div class="empty"><b>Sin tablas en esta consulta</b>La fuente no ha devuelto goleadores, asistencias ni porterías a cero para esta competición. No se inventa ningún dato; puedes reintentarlo con «↻ Actualizar».</div>';
 const note=conservedTablesNote(entry);
 return (note?'<p class="muted sports-leaders-conserved">'+safe(note)+'</p>':"")+'<div class="sports-leaders-grid">'+LEADER_TABLES.map(table=>leadersTableHTML(table,tables[table.key])).join("")+'</div>';
}
function leadersPanel(settings){
 const selected=FOOTBALL.find(x=>x[0]===current.leadersLeague)||FOOTBALL[0],cache=settings?.leadersCache?.[selected[0]];
 return '<section class="card sports-leaders-panel"><div class="sports-results-head"><div><h3>Goleadores, asistencias y porterías a cero</h3><p class="muted">Principales ligas y competiciones de fútbol · fuente ESPN (no oficial) · caché de 45 minutos</p></div><button class="btn secondary" data-leaders-refresh>↻ Actualizar</button></div><div class="sports-leaders-controls"><label for="sportsLeadersLeague">Competición</label><select id="sportsLeadersLeague">'+FOOTBALL.map(([id,name])=>'<option value="'+safe(id)+'" '+(selected[0]===id?"selected":"")+'>'+safe(name)+'</option>').join("")+'</select><span class="pill">'+(cache?.fetchedAt?"Actualizado "+safe(new Date(cache.fetchedAt).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})):"Sin descargar")+'</span></div><div id="sportsLeadersStatus" class="sports-live-status">'+(cache?(clockSuspectCache(cache.fetchedAt)?"Mostrando las últimas tablas guardadas."+clockSuspectNote(cache.fetchedAt):isLeadersCacheFresh(cache)?"Mostrando las últimas tablas guardadas (menos de 45 minutos).":"Las tablas guardadas tienen más de 45 minutos; se actualizarán al consultar."):"Pulsa «↻ Actualizar» para consultar las tres tablas de "+safe(selected[1])+".")+'</div><div id="sportsLeadersContent">'+leadersContentHTML(cache)+'</div></section>';
}
async function refreshLeaders(force){
 const root=mountedRoot;if(!root)return;
 const league=current.leadersLeague,generation=++leadersGeneration;
 const status=root.querySelector("#sportsLeadersStatus"),content=root.querySelector("#sportsLeadersContent");
 const existing=mountedSettings.leadersCache?.[league];
 if(existing&&!force&&isLeadersCacheFresh(existing)){if(status)status.textContent="Mostrando las últimas tablas guardadas (menos de 45 minutos).";return}
 if(status)status.textContent="Consultando goleadores, asistencias y porterías a cero en ESPN…";
 try{
  const tables=await fetchLeaders(league);
  const decision=leadersEntryDecision(existing,tables,league,new Date().toISOString());
  const entry=decision.entry;
  if(decision.keepExisting){
   /* ESPN respondió 200 sin datos: no se sobrescribe la última
      tabla buena ni su fecha; se declara en pantalla. */
   if(generation!==leadersGeneration||root!==mountedRoot||league!==current.leadersLeague)return;
   if(content)content.innerHTML=leadersContentHTML(entry);
   const pill=root.querySelector(".sports-leaders-controls .pill");
   if(pill)pill.textContent="Actualizado "+new Date(entry.fetchedAt).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
   if(status)status.textContent="ESPN ha respondido sin datos en esta consulta. Se conservan las últimas tablas guardadas ("+new Date(entry.fetchedAt).toLocaleString("es-ES")+"). Pulsa «↻ Actualizar» para reintentarlo.";
   return;
  }
  const leadersCache={...(mountedSettings.leadersCache||{}),[league]:entry};
  const keys=Object.keys(leadersCache).sort((a,b)=>(leadersCache[b].fetchedAt||"").localeCompare(leadersCache[a].fetchedAt||""));
  for(const k of keys.slice(12))delete leadersCache[k];
  mountedSettings={...mountedSettings,leadersCache};
  let saved=true;try{await saveSettings()}catch(error){saved=false}
  if(generation!==leadersGeneration||root!==mountedRoot||league!==current.leadersLeague)return;
  if(content)content.innerHTML=leadersContentHTML(entry);
  const pill=root.querySelector(".sports-leaders-controls .pill");if(pill)pill.textContent="Actualizado "+new Date(entry.fetchedAt).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  if(status)status.textContent=(decision.emptyResponse
   ?"Consulta hecha: la fuente no ha devuelto estas tablas para esta competición."
   :"Tablas actualizadas: "+new Date(entry.fetchedAt).toLocaleString("es-ES")+"."+(conservedTablesNote(entry)?" "+conservedTablesNote(entry):""))
   +(saved?"":" No se pudieron guardar en este dispositivo; pueden no estar al reabrir Deportes.");
 }catch(error){
  if(generation!==leadersGeneration||root!==mountedRoot||league!==current.leadersLeague)return;
  if(existing&&!leadersTablesEmpty(existing.tables)){
   if(content)content.innerHTML=leadersContentHTML(existing);
   if(status)status.textContent="No se pudo actualizar. Se conservan las últimas tablas guardadas ("+new Date(existing.fetchedAt).toLocaleString("es-ES")+"). Pulsa «↻ Actualizar» para reintentarlo.";
  }else{
   if(content)content.innerHTML='<div class="empty"><b>No se pudieron consultar las tablas</b>'+safe(error?.message||"Comprueba tu conexión e inténtalo de nuevo.")+' <button class="btn secondary" data-leaders-refresh>Reintentar</button></div>';
   if(status)status.textContent="Consulta no disponible. No se han inventado datos.";
  }
 }
}
function statusFilterHTML(){return '<div class="sports-status-filters">'+["Todos","Próximos","En directo","Finalizados"].map(x=>'<button class="sports-status-filter '+(current.statusFilter===x?"active":"")+'" data-status-filter="'+x+'">'+x+'</button>').join("")+'</div>'}
function filterEvents(events){
 return (events||[]).filter(e=>!current.query||JSON.stringify(e).toLowerCase().includes(current.query.toLowerCase())).filter(e=>{const label=statusLabel(e);if(current.statusFilter==="En directo")return label==="En directo";if(current.statusFilter==="Finalizados")return label==="Finalizado";if(current.statusFilter==="Próximos")return !["En directo","Finalizado","Aplazado / cancelado"].includes(label);return true});
}
function renderFilteredEvents(){
 const root=mountedRoot;if(!root)return;
 const key=cacheKey(current.sport,current.league,current.dateOffset,current.otherSport),cache=cacheFor(mountedSettings,key),list=root.querySelector("#sportsEventList"),count=root.querySelector("#sportsCount");
 if(!list)return;const rows=filterEvents(cache?.events||[]);
 list.innerHTML=rows.length?agendaGroupsHTML(rows,mountedSettings):'<div class="empty">No hay eventos para este filtro.</div>';
 if(count)count.textContent=rows.length+" "+plural(rows.length,"evento","eventos");
 root.querySelectorAll("[data-status-filter]").forEach(b=>b.classList.toggle("active",b.dataset.statusFilter===current.statusFilter));
}

const NEWS_FEEDS=[
 {name:"MARCA",sport:"General",url:"https://www.marca.com/rss/googlenews/portada.xml",home:"https://www.marca.com/"},
 {name:"AS · Fútbol",sport:"Fútbol",url:"https://feeds.as.com/mrss-s/pages/as/site/as.com/section/futbol/portada/",home:"https://as.com/"},
 {name:"AS · Motor",sport:"Motor",url:"https://feeds.as.com/mrss-s/pages/as/site/as.com/section/motor/portada/",home:"https://as.com/"},
 {name:"AS · Baloncesto",sport:"Baloncesto",url:"https://feeds.as.com/mrss-s/pages/as/site/as.com/section/baloncesto/portada/",home:"https://as.com/"},
 {name:"AS · Tenis",sport:"Tenis",url:"https://feeds.as.com/mrss-s/pages/as/site/as.com/section/tenis/portada/",home:"https://as.com/"},
 {name:"Mundo Deportivo",sport:"General",url:"https://www.mundodeportivo.com/feed/rss/home/",home:"https://www.mundodeportivo.com/"},
 {name:"Relevo",sport:"General",url:"https://www.relevo.com/rss/",home:"https://www.relevo.com/"},
];
const NEWS_FILTERS=["Todos","Málaga CF","Fútbol","Baloncesto","Motor","Tenis","Ciclismo","Otros"];
function xmlText(node,names){for(const name of names){const el=node.getElementsByTagName(name)[0];if(el)return (el.textContent||el.getAttribute("href")||"").trim()}return ""}
function newsImage(node,description){
 const media=node.getElementsByTagName("media:content")[0]||node.getElementsByTagName("media:thumbnail")[0]||node.getElementsByTagName("enclosure")[0];
 const direct=media?.getAttribute("url")||"";
 const html=description||"";
 const match=html.match(/<img[^>]+(?:src|data-src)=["']([^"']+)["']/i);
 return direct||match?.[1]||"";
}
function cleanNewsText(value){
 const doc=new DOMParser().parseFromString(String(value||""),"text/html");
 return (doc.body.textContent||"").trim().slice(0,260);
}
const NEWS_PROXIES=[
 {name:"proxy.cors.dev",prefix:"https://proxy.cors.dev/"},
 {name:"AllOrigins",prefix:"https://api.allorigins.win/raw?url="}
];
/* Noticias por robot (news.json) · 2026-12-10: misma dirección que en app.js.
   Cada hora, un trabajo de GitHub Actions descarga los RSS en el servidor
   y guarda news.json en el repo. Si el archivo no existe, está viejo o no
   se puede leer, se usan los proxies como antes. */
const NEWS_ROBOT_URL="https://raw.githubusercontent.com/pelipo522-dotcom/mi-dia-2-0-pruebas/mi-dia-2-0/news.json";
async function fetchRobotSportsNews(){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
 try{
  const response=await fetch(NEWS_ROBOT_URL,{signal:controller.signal,cache:"no-store",headers:{Accept:"application/json"}});
  if(!response.ok)throw new Error("Robot de noticias HTTP "+response.status);
  const doc=await response.json();
  if(!doc||doc.version!==1)throw new Error("El archivo de noticias del robot no es válido.");
  const generatedAt=Date.parse(doc.generatedAt||"");
  if(!Number.isFinite(generatedAt))throw new Error("El archivo de noticias del robot no trae una fecha válida.");
  if(Date.now()-generatedAt<-CLOCK_SKEW_MS)throw new Error("Las noticias del robot vienen fechadas en el futuro respecto a este dispositivo: el reloj puede estar atrasado. Comprueba la fecha y la hora en los ajustes del dispositivo.");
  if(Date.now()-generatedAt>=6*3600000)throw new Error("El archivo de noticias del robot está viejo.");
  const sports=doc.sports;
  if(!sports||!Array.isArray(sports.items)||!sports.items.length)throw new Error("El archivo de noticias del robot no trae deportes.");
  return {fetchedAt:doc.generatedAt,items:sports.items,errors:Array.isArray(sports.errors)?sports.errors:[],total:sports.total||NEWS_FEEDS.length};
 }finally{clearTimeout(timer)}
}
/* Un intento por proxy y fuente, sin reintento inmediato: antes eran
   dos por proxy (7 fuentes × 2 proxies × 2 intentos = 28 peticiones
   por ciclo sin red). El siguiente ciclo lo regula el cortocircuito
   de news96.js. */
async function fetchRSSWithFallback(url){
 let lastError=null;
 for(const proxy of NEWS_PROXIES){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const target=proxy.prefix.endsWith("=")?proxy.prefix+encodeURIComponent(url):proxy.prefix+url;
   const response=await fetch(target,{signal:controller.signal,cache:"no-store",headers:{Accept:"application/rss+xml, application/xml, text/xml"}});
   if(!response.ok)throw new Error(proxy.name+" HTTP "+response.status);
   return await response.text();
  }catch(error){lastError=error}finally{clearTimeout(timer)}
 }
 throw lastError||new Error("Sin respuesta de los proxies");
}
function newsCircuit(){
 return (typeof window!=="undefined"&&window.MiDiaNews96)||null;
}
async function fetchNewsFeed(feed){
 const xml=await fetchRSSWithFallback(feed.url);
 const doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.querySelector("parsererror"))throw new Error("El RSS de "+feed.name+" no tiene un formato válido");
 const nodes=[...doc.getElementsByTagName("item"),...doc.getElementsByTagName("entry")];
 return nodes.slice(0,24).map(node=>{
  const title=xmlText(node,["title"]);
  const linkNode=node.getElementsByTagName("link")[0];
  const link=linkNode?.getAttribute("href")||linkNode?.textContent?.trim()||feed.home;
  const description=xmlText(node,["description","summary","content:encoded","content"]);
  const date=xmlText(node,["pubDate","published","updated","dc:date"]);
  const summary=cleanNewsText(description);return {id:feed.name+"-"+(link||title),publisher:feed.name,sport:inferNewsSport(feed.sport,title,summary),title,summary,date,image:newsImage(node,description),url:link||feed.home};
  }).filter(item=>item.title&&isHttpUrl(item.url));
}
/* Solo http(s) de verdad: sin espacios ni caracteres de control que
   disfracen el esquema (p. ej. « java\tscript:») y con URL parseable.
   Es el helper que valida el enlace «Fuente ↗» y las imágenes. */
function isHttpUrl(value){
 const text=typeof value==="string"?value.trim():"";
 if(!/^https?:\/\//i.test(text)||/[\s\u0000-\u001f\u007f]/.test(text))return false;
 try{const url=new URL(text);return url.protocol==="http:"||url.protocol==="https:"}catch(error){return false}
}
function inferNewsSport(feedSport,title,summary){
 if(feedSport!=="General")return feedSport;
 const t=(String(title||"")+" "+String(summary||"")).toLowerCase();
 if(/tenis|wimbledon|roland garros|us open|atp|wta|alcaraz|sinner/.test(t))return "Tenis";
 if(/baloncesto|basket|nba|wnba|euroliga|acb|liga endesa/.test(t))return "Baloncesto";
 if(/fórmula 1|formula 1|f1|motogp|rally|rallies|motor|gran premio/.test(t))return "Motor";
 if(/ciclismo|vuelta a españa|tour de francia|giro de italia|ciclista/.test(t))return "Ciclismo";
 if(/fútbol|futbol|laliga|premier league|champions|europa league|copa del rey|mundial|selección|liga mx/.test(t))return "Fútbol";
 return "Otros";
}
function newsCard(item){
 const image=isHttpUrl(item.image)?'<img class="sports-news-img" src="'+safe(item.image)+'" alt="" loading="lazy">':"";
 return '<article class="sports-news-item">'+(image?'<div class="sports-news-image">'+image+'</div>':"")+'<div class="sports-news-copy"><div class="sports-news-meta"><b>'+safe(item.publisher)+'</b>'+(isMalagaNews(item)?'<span class="sports-malaga-badge">💙 Málaga CF</span>':"")+'<span>'+safe(item.sport)+'</span><time>'+safe(formatDate(item.date))+'</time></div><a class="sports-news-title" href="'+(isHttpUrl(item.url)?safe(item.url):'#')+'" target="_blank" rel="noopener noreferrer">'+safe(item.title)+'</a>'+(item.summary?'<p>'+safe(item.summary)+'</p>':"")+'<a class="sports-news-link" href="'+(isHttpUrl(item.url)?safe(item.url):'#')+'" target="_blank" rel="noopener noreferrer">Leer en el medio ↗</a></div></article>';
}
const NEWS_SHOWN_FIRST=3,NEWS_SHOWN_STEP=10;
function isMalagaNews(item){return /m[áa]laga/i.test(String(item?.title||"")+" "+String(item?.summary||""))}
function newsFiltered(items){return items.filter(item=>current.newsFilter==="Todos"||(current.newsFilter==="Málaga CF"&&isMalagaNews(item))||item.sport===current.newsFilter||(current.newsFilter==="Otros"&&!["Fútbol","Baloncesto","Motor","Tenis","Ciclismo"].includes(item.sport)))}
function newsListHTML(filtered,emptyHTML){
 if(!filtered.length)return emptyHTML;
 const shown=filtered.slice(0,current.newsShown||NEWS_SHOWN_FIRST);
 const rest=filtered.length-shown.length;
 return shown.map(newsCard).join("")+(rest>0?'<div style="display:flex;justify-content:center;margin:12px 0 4px"><button class="btn secondary" data-news-more>Ver más ('+rest+' restantes)</button></div>':"");
}
function newsPanel(settings){
 const cache=settings?.newsCache||{},items=(Array.isArray(cache.items)?cache.items:[]).filter(item=>item.publisher!=="SPORT");
 const filtered=newsFiltered(items);
 return '<section class="card sports-news"><div class="sports-results-head"><div><h3>Noticias deportivas</h3><p class="muted">Titulares y enlaces de medios deportivos · filtro por deporte y Málaga CF destacado cuando aparece en las fuentes actuales</p></div><button class="btn secondary" data-news-refresh>↻ Actualizar noticias</button></div><div class="sports-news-controls"><label for="sportsNewsFilter">Deporte</label><select id="sportsNewsFilter">'+NEWS_FILTERS.map(x=>'<option '+(current.newsFilter===x?"selected":"")+'>'+safe(x)+'</option>').join("")+'</select><span class="pill">'+(cache.fetchedAt?"Actualizado "+safe(new Date(cache.fetchedAt).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})):"Sin descargar")+'</span></div><div class="sports-live-status" id="sportsNewsStatus">'+(cache.errors?.length?"Algunas fuentes no han respondido. ":"")+(items.length?"Mostrando la última descarga.":"Pulsa Actualizar noticias para consultar los medios.")+safe(clockSuspectNote(cache.fetchedAt))+'</div><div id="sportsNewsList">'+newsListHTML(filtered,'<div class="empty"><b>Aún no hay noticias descargadas</b>Conéctate a Internet y pulsa Actualizar noticias.</div>')+'</div><div class="sports-news-sources"><span>Fuentes:</span> '+NEWS_FEEDS.map(f=>'<a href="'+safe(f.home)+'" target="_blank" rel="noopener noreferrer">'+safe(f.name.split(" · ")[0])+'</a>').filter((x,i,a)=>a.indexOf(x)===i).join(" · ")+'</div></section>';
}

const PRESS_CALENDARS=[
 {name:"AS · Calendario de LaLiga",sport:"football",url:"https://as.com/resultados/futbol/primera/calendario/"},
 {name:"EL PAÍS · Resultados de fútbol",sport:"football",url:"https://elpais.com/deportes/resultados/futbol/"},
 {name:"EL PAÍS · Agenda de fútbol y baloncesto",sport:"all",url:"https://elpais.com/deportes/resultados/"},
 {name:"Mundo Deportivo · Calendario ACB",sport:"basketball",url:"https://www.mundodeportivo.com/resultados/baloncesto/acb"},
 {name:"EL PAÍS · Deportes",sport:"all",url:"https://elpais.com/deportes/"}
];
function pressCalendarsPanel(sportId){
 const links=PRESS_CALENDARS.filter(source=>source.sport==="all"||source.sport===sportId);
 return '<section class="card sports-press"><div class="sports-results-head"><div><h3>Calendarios y previas en prensa gratuita</h3><p class="muted">Fuentes abiertas para contrastar fechas, horarios y noticias de las competiciones</p></div></div><div class="sports-press-links">'+links.map(source=>'<a class="btn secondary" href="'+safe(source.url)+'" target="_blank" rel="noopener noreferrer">'+safe(source.name)+' ↗</a>').join("")+'</div><p class="muted">Algunos medios pueden limitar determinados artículos. Los calendarios y resultados enlazados se consultan directamente en su web.</p></section>';
}
function render(settings,manual){
 const sport=sportFor(current.sport),leagueOptions=sport.leagues||[];
  const selected=sport.id==="football"||sport.id==="basketball"?'<div class="field sports-filter"><label for="sportsLeague">Competición</label><select id="sportsLeague"><option value="featured" '+(current.league==="featured"?"selected":"")+'>Principales competiciones (8)</option>'+leagueOptions.map(([id,name])=>'<option value="'+safe(id)+'" '+(current.league===id?"selected":"")+'>'+safe(name)+'</option>').join("")+'</select></div>':(TSDB_COMPETITIONS[sport.id]?'<div class="field sports-filter"><label for="sportsLeague">Competición</label><select id="sportsLeague"><option value="featured" '+(current.league==="featured"?"selected":"")+'>Todas las competiciones disponibles</option>'+TSDB_COMPETITIONS[sport.id].map(([id,name])=>'<option value="'+id+'" '+(current.league===id?"selected":"")+'>'+safe(name)+'</option>').join("")+'</select></div>':"");
  const other=sport.id==="other"?'<div class="field sports-filter"><label for="sportsOther">Disciplina</label><select id="sportsOther">'+OTHER_SPORTS.map(x=>'<option '+(current.otherSport===x?"selected":"")+'>'+safe(x)+'</option>').join("")+'</select></div>'+(TSDB_OTHER_COMPETITIONS[current.otherSport]?'<div class="field sports-filter"><label for="sportsLeague">Competición</label><select id="sportsLeague"><option value="featured" '+(current.league==="featured"?"selected":"")+' >Todas las competiciones disponibles</option>'+TSDB_OTHER_COMPETITIONS[current.otherSport].map(([id,name])=>'<option value="'+id+'" '+(current.league===id?"selected":"")+'>'+safe(name)+'</option>').join("")+'</select></div>':""):"";
 const tabs=SPORTS.map(s=>'<button class="sports-tab '+(current.sport===s.id?"active":"")+'" data-sport="'+s.id+'"><span>'+s.emoji+'</span>'+safe(s.label)+'</button>').join("");
 const key=cacheKey(current.sport,current.league,current.dateOffset,current.otherSport),cache=cacheFor(settings,key);
 const favs=[...favFor(settings,"favoriteTeams"),...favFor(settings,"favoriteCompetitions")];
 const manualRows=(manual||[]).filter(e=>!current.query||JSON.stringify(e).toLowerCase().includes(current.query.toLowerCase()));
 return '<section class="section-head"><div><h2>Deportes</h2><p>Calendarios, marcadores y competiciones de todo el mundo</p></div><button class="btn primary" data-sports-refresh>↻ Actualizar</button></section>'+
 '<div class="sports-tabs">'+tabs+'</div><section class="card sports-toolbar"><div class="sports-toolbar-top"><div><b>'+sport.emoji+' '+safe(sport.label)+'</b><small>Fechas en horario local del dispositivo</small></div><span class="pill">'+(cache?.fetchedAt?"Última consulta: "+safe(new Date(cache.fetchedAt).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"})):"Aún sin consultar")+'</span></div><div class="sports-filters">'+selected+other+'<div class="field sports-filter"><label for="sportsDate">Día de inicio</label><input id="sportsDate" type="date" value="'+dayISO(localDate(current.dateOffset))+'"></div><div class="field sports-filter"><label for="sportsSearch">Buscar equipo o evento</label><input id="sportsSearch" type="search" placeholder="Ej. Real Madrid" value="'+safe(current.query)+'"></div></div>' +(sport.kind==="tsdb"?'<p class="sports-coverage-note">Cobertura parcial: la modalidad gratuita de TheSportsDB limita los eventos devueltos por consulta diaria. Puede faltar actividad; comprueba también la fuente oficial de cada competición. Aviso MLB: hay incidencias comunicadas en estados y marcadores; los estados «CANC» se muestran como «Estado por verificar», no como cancelación confirmada.</p>':"")+'<div class="sports-toolbar-bottom"><button class="btn secondary" data-sports-day="-1">‹ Día anterior</button><button class="btn secondary" data-sports-day="0">Hoy</button><button class="btn secondary" data-sports-day="1">Día siguiente ›</button><span class="muted">Consulta manual de una ventana de 30 días; no hay actualización en segundo plano.</span></div></section>'+
 (favs.length?'<section class="card sports-favorites"><h3>Mis favoritos</h3><div class="sports-favorite-list">'+favs.map(x=>'<span class="pill">'+safe(x)+'</span>').join("")+'</div></section>':"")+
 (current.sport==="football"?todayPanel(settings,manual):"")+newsPanel(settings)+pressCalendarsPanel(current.sport)+(current.sport==="football"?standingsPanel(settings)+leadersPanel(settings):"")+
 '<section class="card sports-results"><div class="sports-results-head"><div><h3>Eventos y partidos</h3><p class="muted">Todos los eventos disponibles durante los próximos 30 días</p></div><span class="pill" id="sportsCount">'+(cache?.events?.length||0)+' eventos guardados</span></div>'+statusFilterHTML()+'<div id="sportsLiveStatus" class="sports-live-status">'+(cache?"Mostrando los últimos datos guardados.":"Pulsa Actualizar para consultar las fuentes públicas.")+'</div><div id="sportsEventList">'+(cache?.events?.length?agendaGroupsHTML(cache.events.filter(e=>!current.query||JSON.stringify(e).toLowerCase().includes(current.query.toLowerCase())),settings):'<div class="empty"><b>Aún no hay datos descargados</b>Conéctate a Internet y pulsa Actualizar. Los calendarios manuales siguen disponibles.</div>')+'</div></section>'+
 '<section class="card sports-manual"><div class="sports-results-head"><div><h3>Mis eventos guardados</h3><p class="muted">Registros manuales de esta instalación</p></div><button class="btn secondary" data-new="sports">Añadir evento</button></div>'+'<div id="sportsManualStatus" class="sports-live-status" role="status" aria-live="polite"></div>'+(manualRows.length?manualRows.map(e=>'<article class="sports-event sports-event--link" data-match-detail="manual-'+safe(e.id)+'" title="Toca para ver el detalle del partido"><div class="sports-event-date">'+safe(e.date||"")+'</div><div class="sports-event-main"><b>'+safe(e.title||"Evento")+'</b><small>'+safe([e.sport,e.competition,e.homeTeam,e.awayTeam,e.time].filter(Boolean).join(" · "))+'</small>'+(e.date?'<div class="sports-match-actions"><button type="button" class="btn secondary" data-match-ics="manual-'+safe(e.id)+'">📅 Apple Calendar (.ics)</button><button type="button" class="btn secondary" data-match-whatsapp="manual-'+safe(e.id)+'">Compartir por WhatsApp</button></div>':'<small>Sin fecha: no se puede crear el archivo .ics hasta que le pongas fecha.</small><div class="sports-match-actions"><button type="button" class="btn secondary" data-match-whatsapp="manual-'+safe(e.id)+'">Compartir por WhatsApp</button></div>')+'</div><span class="pill">'+safe(e.status?statusLabel(e):"Guardado")+'</span><button type="button" class="item-action" data-delete="sports:'+safe(e.id)+'" aria-label="Eliminar '+safe(e.title||"Evento")+'">×</button></article>').join(""):'<p class="muted">Todavía no tienes eventos manuales.</p>')+'</section>'+
 '<p class="sports-disclaimer">Las fuentes externas son independientes y pueden ofrecer coberturas distintas. ESPN es una interfaz pública no oficial; TheSportsDB tiene límites en su modalidad gratuita; las clasificaciones se consultan bajo demanda en ESPN (sin límite diario propio en la app; se guardan en caché 6 horas) y solo si ESPN no responde se prueba el respaldo gratuito de TheSportsDB en las 5 ligas originales, con un límite prudente de 5 consultas diarias a ese respaldo; las tablas de goleadores, asistencias y porterías a cero se consultan en ESPN al abrir Deportes o cambiar de competición si la caché local tiene más de 45 minutos, y si la fuente no publica alguna tabla para una competición se dice expresamente sin inventar datos. Las noticias se leen del archivo que actualiza cada hora el robot de GitHub; si el archivo no está disponible, los RSS se leen a través de proxies públicos (proxy.cors.dev, con AllOrigins como respaldo) porque los medios no permiten la lectura directa desde Safari; si un medio no responde en ninguno, aparece en Fuentes sin respuesta y se puede abrir desde Fuentes. OpenF1 ofrece datos históricos desde 2023 y reserva el directo para planes de pago. La aplicación no garantiza marcadores en directo ni actualizaciones en segundo plano. «Dónde verlo en España» es una guía legal y conservadora verificada el 2026-12-19: el partido en abierto de DAZN en LaLiga se marca «por comprobar» y nunca como confirmado para un partido concreto; sin enlaces piratas ni VPN.</p>';
}
async function saveSettings(){
 mountedSettings={...mountedSettings};
 await persistSettings(mountedSettings);
}
async function refresh(force){
 try{await refreshInner(force)}catch(error){
  const status=mountedRoot?.querySelector("#sportsLiveStatus");
  if(status)status.textContent="No se pudo actualizar Deportes: "+((error&&error.message)||"error desconocido")+". Se conservan los últimos datos guardados.";
  if(typeof console!=="undefined"&&console.error)console.error("Deportes:",error);
 }
}
async function refreshInner(force){
 const root=mountedRoot;if(!root)return;
 const generation=++refreshGeneration;
 const key=cacheKey(current.sport,current.league,current.dateOffset,current.otherSport),existing=cacheFor(mountedSettings,key);
 const list=root.querySelector("#sportsEventList"),status=root.querySelector("#sportsLiveStatus"),count=root.querySelector("#sportsCount");
 if(existing?.events?.length&&!force){renderFilteredEvents();status.textContent="Datos guardados: "+new Date(existing.fetchedAt).toLocaleString("es-ES");return}
 status.textContent="Consultando fuentes deportivas…";
 try{
  const fetched=filterCalendarWindow(await fetchEvents(),current.dateOffset);
  if(generation!==refreshGeneration||root!==mountedRoot)return;
  const failures=fetched.filter(e=>e.error),fresh=fetched.filter(e=>!e.error);
  if(failures.length&&existing?.events?.length&&!fresh.length){
   renderFilteredEvents();
   status.textContent="No se pudo actualizar. Se conservan los últimos datos descargados ("+new Date(existing.fetchedAt).toLocaleString("es-ES")+").";
   return;
  }
  const failedDates=new Set(failures.map(e=>e.date?dayISO(new Date(e.date)):null).filter(Boolean));
  const failedCompetitions=new Set(failures.map(e=>e.competition).filter(Boolean));
  const retained=(existing?.events||[]).filter(old=>{
   const oldDate=old.date?dayISO(new Date(old.date)):null;
   return (failedDates.has(oldDate)||failedCompetitions.has(old.competition))&&!fresh.some(item=>item.id===old.id);
  });
  const events=[...fresh,...retained,...failures],fetchedAt=new Date().toISOString(),cache={...(mountedSettings.cache||{})};
  cache[key]={fetchedAt,events:events.slice(0,250)};
  const keys=Object.keys(cache).sort((a,b)=>(cache[b].fetchedAt||"").localeCompare(cache[a].fetchedAt||""));
  for(const k of keys.slice(12))delete cache[k];
  mountedSettings={...mountedSettings,cache};await saveSettings();
  renderFilteredEvents();
  status.textContent="Actualizado: "+new Date(fetchedAt).toLocaleString("es-ES")+" · "+(failures.length?"Algunas fechas o competiciones no respondieron; se conservan sus últimos datos disponibles.":fresh.length?"Calendario de 30 días consultado correctamente.":"La fuente respondió, pero no comunicó eventos en esta ventana de 30 días.");
  count.textContent=filterEvents(events).length+" "+plural(filterEvents(events).length,"evento","eventos");
  const pill=root.querySelector(".sports-toolbar-top .pill");if(pill)pill.textContent="Última consulta: "+new Date(fetchedAt).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit"});
 }catch(error){
  if(generation!==refreshGeneration||root!==mountedRoot)return;
  if(existing?.events?.length){renderFilteredEvents();status.textContent="Sin conexión con la fuente. Mostrando la última descarga ("+new Date(existing.fetchedAt).toLocaleString("es-ES")+")."+clockSuspectNote(existing.fetchedAt)}
  else{list.innerHTML='<div class="empty"><b>No se pudo conectar</b>Comprueba Internet o inténtalo más tarde. No se han eliminado tus datos guardados.</div>';status.textContent="Consulta no disponible."}
 }
}

/* Un solo ciclo en marcha: abrir Deportes, el Asesor y el refresco
   automático a la vez comparten la misma promesa en vez de lanzar
   tres ciclos de proxies. El resultado alimenta el cortocircuito
   compartido de news96.js (fallo total = ningún titular). */
let sportsNewsInFlight=null;
function fetchSportsNews(){
 if(sportsNewsInFlight)return sportsNewsInFlight;
 sportsNewsInFlight=(async()=>{
  try{
   const robot=await fetchRobotSportsNews();
   if(robot){newsCircuit()?.registerNewsSuccess?.();return robot}
  }catch(error){console.warn("Noticias deportivas robot:",error)}
  const results=await Promise.allSettled(NEWS_FEEDS.map(fetchNewsFeed));
  const items=[],errors=[];
  results.forEach((result,index)=>{if(result.status==="fulfilled")items.push(...result.value);else errors.push(NEWS_FEEDS[index].name)});
  const unique=[...new Map(items.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0)).map(item=>[item.url,item])).values()].slice(0,100);
  if(unique.length)newsCircuit()?.registerNewsSuccess?.();
  else newsCircuit()?.registerNewsFailure?.();
  return {fetchedAt:new Date().toISOString(),items:unique,errors,total:NEWS_FEEDS.length};
 })().finally(()=>{sportsNewsInFlight=null});
 return sportsNewsInFlight;
}
async function refreshNews(force){
 const root=mountedRoot;if(!root)return;
 try{await refreshNewsInner(force)}catch(error){
  const status=root.querySelector("#sportsNewsStatus");
  if(status)status.textContent="No se pudieron actualizar las noticias deportivas: "+((error&&error.message)||"error desconocido")+". Se conservan las últimas guardadas; pulsa «↻ Actualizar noticias» para reintentarlo.";
 }
}
async function refreshNewsInner(force){
 const root=mountedRoot;if(!root)return;
 current.newsShown=NEWS_SHOWN_FIRST;
 const status=root.querySelector("#sportsNewsStatus"),list=root.querySelector("#sportsNewsList");
 const existing=mountedSettings.newsCache||{};
 if(!force&&existing.fetchedAt&&isCacheFresh(existing.fetchedAt,30*60*1000)){
  if(status)status.textContent="Mostrando la última descarga guardada.";
  return;
 }
 /* Automático: cortocircuito compartido (backoff tras fallo total y
    un ciclo en marcha). Manual (force, botón «↻ Actualizar
    noticias»): siempre se intenta, es decisión explícita. */
 const circuit=newsCircuit();
 if(circuit?.registerNewsAttempt){
  const gate=circuit.registerNewsAttempt(Date.now(),{manual:Boolean(force)});
  if(!gate.allowed){
   if(status)status.textContent="Sin conexión en el último intento: no se vuelve a consultar a los proxies hasta que pase la espera. "+gate.message+" Se conservan los titulares guardados"+(existing.fetchedAt?" del "+new Date(existing.fetchedAt).toLocaleString("es-ES"):"")+".";
   return;
  }
 }
 if(status)status.textContent="Consultando noticias de los medios…"+clockSuspectNote(existing.fetchedAt);
 const {items:unique,errors,fetchedAt}=await fetchSportsNews();
 if(unique.length){
  mountedSettings={...mountedSettings,newsCache:{fetchedAt,items:unique,errors}};
  let saved=true;try{await saveSettings()}catch(error){saved=false}
  const filtered=newsFiltered(unique);
  if(list)list.innerHTML=newsListHTML(filtered,'<div class="empty">No hay noticias para este filtro.</div>');
  if(status)status.textContent="Actualizado: "+new Date(fetchedAt).toLocaleString("es-ES")+(errors.length?" · Fuentes sin respuesta: "+errors.join(", ")+". Puedes abrirlas desde Fuentes.":" · Todas las fuentes respondieron.")+(saved?"":" No se pudieron guardar en este dispositivo; pueden no estar al reabrir Deportes.");
 }else{
  const snapshot=circuit?.newsCircuitSnapshot?.();
  if(status)status.textContent="No se pudo leer ningún RSS a través de los proxies. Comprueba la conexión y pulsa «↻ Actualizar noticias» para reintentarlo ahora; puedes abrir los periódicos desde Fuentes."+(errors.length?" Fuentes sin respuesta: "+errors.join(", ")+".":"")+(snapshot?.nextRetryAt?" El próximo intento automático será el "+new Date(snapshot.nextRetryAt).toLocaleString("es-ES")+".":"")+(existing.items?.length?" Se conservan los titulares guardados"+(existing.fetchedAt?" del "+new Date(existing.fetchedAt).toLocaleString("es-ES"):"")+".":"");
  /* El fallo NO renueva fetchedAt: la fecha guardada sigue siendo la
     de la última descarga buena, no la del intento fallido. */
  mountedSettings={...mountedSettings,newsCache:{...existing,items:existing.items||[],errors,lastFailureAt:new Date().toISOString()}};
  try{await saveSettings()}catch(error){
   if(status)status.textContent+=" Además, no se pudo guardar el estado en este dispositivo.";
  }
  if(list&&!existing.items?.length)list.innerHTML='<div class="empty"><b>Noticias no disponibles</b>Los enlaces a los periódicos siguen disponibles en Fuentes.</div>';
 }
}

function redraw(){mountedRoot.innerHTML=render(mountedSettings,manualRecords)}
function bind(root){
 /* A-24 (CSP): sin onerror inline; las imágenes de noticias que fallan se
    ocultan con un listener delegado en fase de captura (el error de <img>
    no burbujea, pero sí se captura). */
 root.addEventListener("error",e=>{const img=e.target;if(img&&img.tagName==="IMG"&&img.classList.contains("sports-news-img"))img.style.display="none"},true);
 root.addEventListener("click",async e=>{
  const groupHead=e.target.closest("[data-sports-group-toggle]");
  if(groupHead){
   const scope=groupHead.dataset.sportsGroupScope,collapsed=toggleSportsGroup(scope,groupHead.dataset.sportsGroupId);
   applySportsGroupState(root,groupHead,collapsed);
   /* La etiqueta de «plegar/desplegar todo» sigue al estado real aunque
      se pliegue grupo a grupo. */
   const heads=[...(root.querySelectorAll('[data-sports-group-scope="'+scope+'"]')||[])];
   const allButton=heads.length>1?root.querySelector('[data-sports-groups-all="'+scope+'"]'):null;
   if(allButton)allButton.textContent=heads.every(h=>typeof h.getAttribute==="function"&&h.getAttribute("aria-expanded")==="false")?"Desplegar todo":"Plegar todo";
   return;
  }
  const groupsAll=e.target.closest("[data-sports-groups-all]");
  if(groupsAll){
   const scope=groupsAll.dataset.sportsGroupsAll;
   const heads=[...(root.querySelectorAll('[data-sports-group-scope="'+scope+'"]')||[])];
   const collapse=heads.some(h=>typeof h.getAttribute==="function"&&h.getAttribute("aria-expanded")==="true");
   for(const head of heads){setSportsGroupCollapsed(scope,head.dataset.sportsGroupId,collapse);applySportsGroupState(root,head,collapse)}
   groupsAll.textContent=collapse?"Desplegar todo":"Plegar todo";
   return;
  }
  const tab=e.target.closest("[data-sport]");if(tab){current.sport=tab.dataset.sport;current.league=(current.sport==="football"||current.sport==="basketball")?"featured":(sportFor(current.sport).leagues?.[0]?.[0]||"featured");current.dateOffset=0;redraw();guardSportsAction(refresh(true),"#sportsLiveStatus","No se pudo actualizar Deportes.");return}
  if(e.target.closest("[data-sports-refresh]")){guardSportsAction(refresh(true),"#sportsLiveStatus","No se pudo actualizar Deportes.");return}
  if(e.target.closest("[data-news-refresh]")){guardSportsAction(refreshNews(true),"#sportsNewsStatus","No se pudieron actualizar las noticias deportivas.");return}
  const moreBtn=e.target.closest("[data-news-more]");if(moreBtn){current.newsShown=(current.newsShown||NEWS_SHOWN_FIRST)+NEWS_SHOWN_STEP;const list=root.querySelector("#sportsNewsList"),items=mountedSettings.newsCache?.items||[];if(list)list.innerHTML=newsListHTML(newsFiltered(items),'<div class="empty">No hay noticias para este filtro.</div>');return}
  if(e.target.closest("[data-standings-refresh]")){guardSportsAction(refreshStandings(true),"#sportsStandingsStatus","No se pudo consultar la clasificación.");return}
  if(e.target.closest("[data-today-refresh]")){guardSportsAction(refreshToday(true),"#sportsTodayStatus","No se pudo actualizar hoy y ayer.");return}
  const todayFilter=e.target.closest("[data-today-filter]");if(todayFilter){current.todayFilter=todayFilter.dataset.todayFilter;redraw();return}
  const icsBtn=e.target.closest("[data-match-ics]");if(icsBtn){const match=findKnownEvent(icsBtn.dataset.matchIcs);if(match)guardSportsAction(shareMatchIcs(match),"#sportsManualStatus","No se ha podido generar el archivo .ics.");else setTodayStatus("No se encontró el partido en la caché. Actualiza Deportes e inténtalo de nuevo.");return}
  const waBtn=e.target.closest("[data-match-whatsapp]");if(waBtn){const match=findKnownEvent(waBtn.dataset.matchWhatsapp);if(match)guardSportsAction(shareMatchWhatsApp(match),"#sportsManualStatus","No se ha podido abrir WhatsApp.");else setTodayStatus("No se encontró el partido en la caché. Actualiza Deportes e inténtalo de nuevo.");return}
  if(e.target.closest("[data-leaders-refresh]")){guardSportsAction(refreshLeaders(true),"#sportsLeadersStatus","No se pudieron consultar goleadores, asistencias y porterías a cero.");return}
  const statusButton=e.target.closest("[data-status-filter]");if(statusButton){current.statusFilter=statusButton.dataset.statusFilter;renderFilteredEvents();return}
  const day=e.target.closest("[data-sports-day]");if(day){current.dateOffset=day.dataset.sportsDay==="0"?0:current.dateOffset+Number(day.dataset.sportsDay);const input=root.querySelector("#sportsDate");if(input)input.value=dayISO(localDate(current.dateOffset));guardSportsAction(refresh(true),"#sportsLiveStatus","No se pudo actualizar Deportes.");return}
  const team=e.target.closest("[data-fav-team]");if(team){const value=team.dataset.favTeam,items=favFor(mountedSettings,"favoriteTeams");mountedSettings.favoriteTeams=items.includes(value)?items.filter(x=>x!==value):[...items,value];try{await saveSettings()}catch(error){mountedSettings.favoriteTeams=items;redraw();const st=root.querySelector("#sportsLiveStatus");if(st)st.textContent="No se pudo guardar el equipo favorito: "+((error&&error.message)||"error desconocido")+". No se ha cambiado nada.";return}redraw();guardSportsAction(refresh(false),"#sportsLiveStatus","No se pudo actualizar Deportes.");return}
  const comp=e.target.closest("[data-fav-comp]");if(comp){const value=comp.dataset.favComp,items=favFor(mountedSettings,"favoriteCompetitions");mountedSettings.favoriteCompetitions=items.includes(value)?items.filter(x=>x!==value):[...items,value];try{await saveSettings()}catch(error){mountedSettings.favoriteCompetitions=items;redraw();const st=root.querySelector("#sportsLiveStatus");if(st)st.textContent="No se pudo guardar la competición favorita: "+((error&&error.message)||"error desconocido")+". No se ha cambiado nada.";return}redraw();guardSportsAction(refresh(false),"#sportsLiveStatus","No se pudo actualizar Deportes.");return}
 });
 root.addEventListener("change",e=>{
  if(e.target.id==="sportsLeague"){current.league=e.target.value;guardSportsAction(refresh(true),"#sportsLiveStatus","No se pudo actualizar Deportes.")}
  if(e.target.id==="sportsStandingsLeague"){current.standingsLeague=e.target.value;const chosen=standingsCacheFor(mountedSettings,STANDING_LEAGUES.find(x=>x.id===current.standingsLeague)||STANDING_LEAGUES[0]),content=root.querySelector("#sportsStandingsContent"),status=root.querySelector("#sportsStandingsStatus"),chosenAge=cacheAgeMs(chosen?.fetchedAt);updateStandingsPill(root,chosen);if(content)content.innerHTML=standingsTableHTML(chosen);if(status)status.textContent=standingsHasRows(chosen)?(clockSuspectCache(chosen.fetchedAt)?"Mostrando la última clasificación guardada."+clockSuspectNote(chosen.fetchedAt):chosenAge>STANDINGS_CACHE_MS?"La tabla guardada tiene más de 6 horas y puede estar desactualizada.":"Mostrando la última clasificación guardada."):"Pulsa «Consultar clasificación» para descargarla."}
  if(e.target.id==="sportsLeadersLeague"){current.leadersLeague=e.target.value;const chosen=mountedSettings.leadersCache?.[current.leadersLeague],content=root.querySelector("#sportsLeadersContent"),status=root.querySelector("#sportsLeadersStatus"),pill=root.querySelector(".sports-leaders-controls .pill");if(content)content.innerHTML=leadersContentHTML(chosen);if(pill)pill.textContent=chosen?.fetchedAt?"Actualizado "+new Date(chosen.fetchedAt).toLocaleString("es-ES",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}):"Sin descargar";if(status)status.textContent=chosen&&isLeadersCacheFresh(chosen)?"Mostrando las últimas tablas guardadas (menos de 45 minutos).":"Consultando las tablas de esta competición…";if(!chosen||!isLeadersCacheFresh(chosen))guardSportsAction(refreshLeaders(false),"#sportsLeadersStatus","No se pudieron consultar goleadores, asistencias y porterías a cero.")}
  if(e.target.id==="sportsNewsFilter"){current.newsFilter=e.target.value;current.newsShown=NEWS_SHOWN_FIRST;const list=root.querySelector("#sportsNewsList"),items=mountedSettings.newsCache?.items||[];if(list)list.innerHTML=newsListHTML(newsFiltered(items),'<div class="empty">No hay noticias para este filtro.</div>')}
  if(e.target.id==="sportsDate"){const picked=new Date(e.target.value+"T12:00:00"),base=new Date();base.setHours(12,0,0,0);current.dateOffset=Math.round((picked-base)/DAY_MS);guardSportsAction(refresh(true),"#sportsLiveStatus","No se pudo actualizar Deportes.")}
  if(e.target.id==="sportsOther"){current.otherSport=e.target.value;current.league="featured";redraw();refresh(true)}
 });
 root.addEventListener("input",e=>{
  if(e.target.id==="sportsSearch"){current.query=e.target.value;renderFilteredEvents()}
 });
}
async function mount(root,settings,onSave,manual,deps){
 if(!root)return;
 mountedRoot=root;mountedSettings=settings||{};persistSettings=onSave||persistSettings;manualRecords=manual||[];mountedDeps=deps||{};
 redraw();bind(root);
 const key=cacheKey(current.sport,current.league,current.dateOffset,current.otherSport),cache=cacheFor(mountedSettings,key);
 const hasFailedEntries=(cache?.events||[]).some(event=>event.error);
 /* Fecha futura más allá de la tolerancia = no fresca: se refresca
    y el aviso de reloj queda en el estado (refreshInner). */
 if(!cache?.fetchedAt||!cache?.events?.length||hasFailedEntries||!isCacheFresh(cache.fetchedAt,15*60*1000))await guardSportsAction(refresh(true),"#sportsLiveStatus","No se pudo actualizar Deportes.");
 else await guardSportsAction(refresh(false),"#sportsLiveStatus","No se pudo actualizar Deportes.");
 /* Automático al abrir: pasa por el cortocircuito (force=false);
    antes era refreshNews(true) y cada reapertura sin red lanzaba
    otro ciclo completo a los proxies. */
 if(!isCacheFresh(mountedSettings.newsCache?.fetchedAt,60*60*1000))refreshNews(false).catch(error=>{const st=mountedRoot?.querySelector("#sportsNewsStatus");if(st)st.textContent="No se pudieron actualizar las noticias deportivas: "+((error&&error.message)||"error desconocido")+". Se conservan las últimas guardadas.";if(typeof console!=="undefined"&&console.error)console.error("Noticias deportivas:",error)});
 if(current.sport==="football"&&!isLeadersCacheFresh(mountedSettings.leadersCache?.[current.leadersLeague]))guardSportsAction(refreshLeaders(false),"#sportsLeadersStatus","No se pudieron consultar goleadores, asistencias y porterías a cero.");
 if(current.sport==="football")guardSportsAction(refreshToday(false),"#sportsTodayStatus","No se pudo actualizar hoy y ayer.");
}
window.MiDiaSports={render, mount, refreshNewsCache:fetchSportsNews, version:"1.0.0",pure:{render,manualAsEvent,watchInfo,todayMatches,yesterdayResults,groupByCompetition,groupByDay,collapsibleGroupsHTML,competitionGroupsHTML,agendaGroupsHTML,isSportsGroupCollapsed,setSportsGroupCollapsed,toggleSportsGroup,collapsedSportsGroups,countdownText,nextFavoriteMatches,buildMatchIcs,matchWhatsAppText,todayPanel,parseEspnStandings,standingsTableHTML,standingsPanel,standingsPillText,standingsHasRows,STANDING_LEAGUES,WATCH_RULES,WATCH_VERIFIED,isMalagaNews,newsFiltered,allKnownEvents,parseLeaders,translateLeaderDisplay,leadersTableHTML,leadersContentHTML,leadersPanel,leadersUrls,fetchLeaders,isLeadersCacheFresh,LEADERS_CACHE_MS,LEADER_TABLES,FOOTBALL,statusLabel,eventCard,isHttpUrl,isCacheFresh,cacheAgeMs,clockSuspectCache,clockSuspectNote,CLOCK_SKEW_MS,leadersEntryDecision,conservedTablesNote,fetchSportsNews,fetchRSSWithFallback,newsPanel}};
})();