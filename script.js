(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const state = { telemetry: null, demo: false, history: [], positions: [], events: [], source: null, lastEventStatus: '', audioContext: null, toneOscillator: null, installPrompt: null, cameraRetryTimer: null, cameraHls: null };
  const clamp = (n, min, max) => n === null || n === undefined || n === '' ? null : Math.max(min, Math.min(max, Number(n) || 0));
  const fmt = (n, digits = 1) => n === null || n === undefined || n === '' ? '—' : Number(n).toFixed(digits);
  const nowTime = () => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const defaults = () => ({ stationId: 'ARMOR-01', water: { depthM: null, lowWet: null, mediumWet: null, highWet: null }, power: { batteryPercent: null, batteryVoltage: null, solarWatts: null, chargeState: null }, stability: { pitchDeg: null, rollDeg: null }, waterQuality: { ph: null, dissolvedOxygenMgL: null, turbidityNtu: null }, gps: { latitude: null, longitude: null, satellites: null, rssiDbm: null, snrDb: null, radio: null }, camera: { online: false }, alarms: { visual: false, acoustic: false } });
  function normalize(input) {
    const d = defaults(); if (!input || typeof input !== 'object') return d;
    const src = input.telemetry && typeof input.telemetry === 'object' ? input.telemetry : input;
    const get = (o, keys, fallback) => { for (const k of keys) if (o && o[k] !== undefined && o[k] !== null) return o[k]; return fallback; }; const boolOrNull = v => v == null ? null : Boolean(v);
    const water = src.water || src.waterLevel || src.sensors || {}; const power = src.power || src.battery || {}; const stability = src.stability || src.imu || src.gyroscope || {}; const quality = src.waterQuality || src.quality || {}; const gps = src.gps || src.location || {}; const camera = src.camera || {};
    return { stationId: get(src, ['stationId','deviceId','id'], d.stationId), timestamp: src.timestamp || src.time || null,
      water: { depthM: clamp(get(water,['depthM','depth_m','depth','waterDepthM'],d.water.depthM),0,8), lowWet: boolOrNull(get(water,['lowWet','low','lowSensorWet'],d.water.lowWet)), mediumWet: boolOrNull(get(water,['mediumWet','medium','mediumSensorWet'],d.water.mediumWet)), highWet: boolOrNull(get(water,['highWet','high','highSensorWet'],d.water.highWet)) },
      power: { batteryPercent: clamp(get(power,['batteryPercent','batteryPct','soc'],d.power.batteryPercent),0,100), batteryVoltage: clamp(get(power,['batteryVoltage','voltageV','voltage'],d.power.batteryVoltage),0,100), solarWatts: clamp(get(power,['solarWatts','solarPowerW','solarW'],d.power.solarWatts),0,10000), chargeState: (get(power,['chargeState','mpptState','state'],d.power.chargeState) ?? null) === null ? null : String(get(power,['chargeState','mpptState','state'],d.power.chargeState)).toLowerCase() },
      stability: { pitchDeg: clamp(get(stability,['pitchDeg','pitch','pitchDegrees'],d.stability.pitchDeg),-90,90), rollDeg: clamp(get(stability,['rollDeg','roll','rollDegrees'],d.stability.rollDeg),-90,90) },
      waterQuality: { ph: clamp(get(quality,['ph','pH'],d.waterQuality.ph),0,14), dissolvedOxygenMgL: clamp(get(quality,['dissolvedOxygenMgL','dissolvedOxygen','doMgL','do'],d.waterQuality.dissolvedOxygenMgL),0,30), turbidityNtu: clamp(get(quality,['turbidityNtu','turbidity','ntu'],d.waterQuality.turbidityNtu),0,4000) },
      gps: { latitude: clamp(get(gps,['latitude','lat'],d.gps.latitude),-90,90), longitude: clamp(get(gps,['longitude','lon','lng'],d.gps.longitude),-180,180), satellites: clamp(get(gps,['satellites','satelliteCount','sats'],d.gps.satellites),0,99), rssiDbm: clamp(get(gps,['rssiDbm','rssi'],d.gps.rssiDbm),-200,0), snrDb: clamp(get(gps,['snrDb','snr'],d.gps.snrDb),-50,50), radio: get(gps,['radio','link'],d.gps.radio) },
      camera: { online: Boolean(get(camera,['online','connected'],false)) }, diagnostics: { temperatureC: clamp(get(src.diagnostics || {},['temperatureC'],null),-50,100), waterDistanceCm: clamp(get(src.diagnostics || {},['waterDistanceCm'],null),0,1000), floatSwitchActive: get(src.diagnostics || {},['floatSwitchActive'],null), rainCount: clamp(get(src.diagnostics || {},['rainCount'],null),0,1000000000) }, alarms: src.alarms || d.alarms };
  }
  function statusFor(t) { const w=t.water||{}; const hasDepth=w.depthM!==null&&w.depthM!==undefined; const hasFloat=[w.lowWet,w.mediumWet,w.highWet].some(v=>v!==null&&v!==undefined); if(!hasDepth&&!hasFloat)return 'waiting'; if ((hasDepth&&w.depthM>=5.6)||w.highWet===true) return 'critical'; if ((hasDepth&&w.depthM>=3.2)||w.mediumWet===true) return 'warning'; return 'normal'; }
  function recordEvent(title, detail, level='info') { const item = { title, detail, level, time: nowTime() }; state.events.unshift(item); state.events = state.events.slice(0, 7); renderEvents(); }
  function renderEvents() { const list = $('eventList'); list.replaceChildren(); if (!state.events.length) { const empty = document.createElement('li'); empty.className='event-item'; empty.textContent='No recent events'; list.append(empty); return; } state.events.forEach(e => { const li=document.createElement('li');li.className='event-item';const mark=document.createElement('span');mark.className='event-mark '+(e.level==='critical'?'event-critical':e.level==='warning'?'event-warning':'event-info');const body=document.createElement('div');const title=document.createElement('strong');title.textContent=e.title;const p=document.createElement('p');p.textContent=e.detail;body.append(title,p);const time=document.createElement('time');time.textContent=e.time;li.append(mark,body,time);list.append(li); }); }
  function render(t) {
    const status = statusFor(t); const depth = t.water.depthM; const percent = depth == null ? 0 : depth / 8 * 100;
    $('stationId').textContent = String(t.stationId || 'ARMOR-01'); $('dataMode').textContent = 'Device telemetry'; $('updatedAt').textContent = nowTime();
    const banner=$('statusBanner'); banner.className='status-banner status-'+status; $('overallStatus').textContent = status==='critical'?'Critical':status==='warning'?'Warning':status==='waiting'?'Waiting for data':'Normal'; $('statusMessage').textContent = status==='critical'?'Critical water level detected. Check the site and response plan.':status==='warning'?'Water level is at the warning threshold or the medium float is wet.':status==='waiting'?'Waiting for water-level sensor data.':'Water level is below the warning threshold.'; $('depthSummary').textContent=fmt(depth,2); $('depthValue').textContent=fmt(depth,2);
    const gauge=$('depthGauge');gauge.setAttribute('aria-valuenow',depth==null?'0':depth.toFixed(2));gauge.setAttribute('aria-valuetext',depth==null?'Waiting for readings':`${fmt(depth,2)} metres`);gauge.className='depth-gauge status-'+status;$('gaugeWater').style.height=percent+'%';
    $('lowState').textContent=t.water.lowWet==null?'—':t.water.lowWet?'Wet':'Dry';$('mediumState').textContent=t.water.mediumWet==null?'—':t.water.mediumWet?'Wet':'Dry';$('highState').textContent=t.water.highWet==null?'—':t.water.highWet?'Wet':'Dry';$('lowDot').className='sensor-dot'+(t.water.lowWet?' wet':'');$('mediumDot').className='sensor-dot'+(t.water.mediumWet?' wet':'');$('highDot').className='sensor-dot'+(t.water.highWet?' critical':'');
    if(depth!=null)state.history.push(depth);state.history=state.history.slice(-60);renderChart(); const change=depth==null?null:state.history.length>1?depth-state.history[Math.max(0,state.history.length-11)]:0;$('depthChange').textContent=change==null?'—':(change>=0?'+':'')+fmt(change,2)+' m';$('depthTrend').textContent=change==null?'Waiting for readings':Math.abs(change)<.02?'Nearly steady':change>0?'Rising slowly':'Falling slowly';$('depthTrend').style.color=change!=null&&change>.15?'var(--amber)':'var(--green)';
    const p=t.power;$('batteryPercent').textContent=p.batteryPercent==null?'—':`${Math.round(p.batteryPercent)}%`;$('batteryVoltage').textContent=fmt(p.batteryVoltage,1)+' V';$('solarWatts').textContent=fmt(p.solarWatts,0)+' W';$('batteryFill').style.width=(p.batteryPercent??0)+'%';$('batteryProgress').style.width=(p.batteryPercent??0)+'%';$('batteryMeter').setAttribute('aria-valuenow',p.batteryPercent??0);$('chargeState').textContent=p.chargeState?capitalize(p.chargeState):'Waiting';$('mpptStatus').textContent=p.solarWatts==null?'Waiting for readings':p.solarWatts>1?'Charging':'No solar input';$('batteryProgress').style.background=p.batteryPercent<20?'var(--red)':p.batteryPercent<40?'var(--amber)':'var(--green)';$('batteryFill').style.background=p.batteryPercent<20?'var(--red)':p.batteryPercent<40?'var(--amber)':'var(--green)';
    const pitch=t.stability.pitchDeg,roll=t.stability.rollDeg,lean=Math.max(Math.abs(pitch??0),Math.abs(roll??0));$('pitchValue').textContent=pitch==null?'—':(pitch>=0?'+':'')+fmt(pitch,1)+'°';$('rollValue').textContent=roll==null?'—':(roll>=0?'+':'')+fmt(roll,1)+'°';$('levelBubble').style.transform=`translate(${clamp((roll??0)*2.1,-48,48)}px, ${clamp((pitch??0)*2.1,-48,48)}px)`;const stable=pitch==null||roll==null?'Waiting':lean<8?'Stable':lean<18?'Leaning':'Unstable';$('stabilityState').textContent=stable;$('stabilityState').className='state-chip '+(stable==='Stable'?'state-good':stable==='Leaning'?'state-warning':stable==='Unstable'?'state-bad':'');
    const ph=t.waterQuality.ph;$('phValue').textContent=fmt(ph,1);$('phMeter').setAttribute('aria-valuenow',ph??0);$('phMarker').style.left=((ph??0)/14*100)+'%';const phOk=ph!=null&&ph>=6.5&&ph<=8.5;$('phState').textContent=ph==null?'Waiting':phOk?'In safe range':ph<6.5?'Below safe range':'Above safe range';$('phState').className='state-chip '+(ph==null?'':phOk?'state-good':'state-warning');
    const dox=t.waterQuality.dissolvedOxygenMgL;$('doValue').textContent=fmt(dox,1);const doBand=dox==null?'Waiting':dox<3?'Low':dox<5?'Fair':'Good';$('doState').textContent=doBand;$('doState').className='state-chip '+(doBand==='Good'?'state-good':doBand==='Fair'?'state-warning':doBand==='Low'?'state-bad':'');$('doMarker').style.left=(clamp((dox??0)/12,0,1)*100)+'%';const ntu=t.waterQuality.turbidityNtu;$('turbValue').textContent=ntu==null?'—':Math.round(ntu).toLocaleString();const turbBand=ntu==null?'Waiting':ntu<25?'Clear':ntu<100?'Murky':'Very muddy';$('turbState').textContent=turbBand;$('turbState').className='state-chip '+(turbBand==='Clear'?'state-good':turbBand==='Murky'?'state-warning':turbBand==='Very muddy'?'state-bad':'');$('turbMarker').style.left=(clamp((ntu??0)/200,0,1)*100)+'%';
    const g=t.gps;$('latitude').textContent=g.latitude==null?'—':Math.abs(g.latitude).toFixed(5)+'° '+(g.latitude>=0?'N':'S');$('longitude').textContent=g.longitude==null?'—':Math.abs(g.longitude).toFixed(5)+'° '+(g.longitude>=0?'E':'W');$('satellites').textContent=g.satellites==null?'—':Math.round(g.satellites);$('rssi').textContent=g.rssiDbm==null?'—':Math.round(g.rssiDbm)+' dBm';$('snr').textContent=g.snrDb==null?'—':fmt(g.snrDb,1)+' dB';if(g.latitude!=null&&g.longitude!=null){$('mapLink').href=`https://www.openstreetmap.org/?mlat=${g.latitude}&mlon=${g.longitude}#map=16/${g.latitude}/${g.longitude}`;$('mapLink').removeAttribute('aria-disabled');state.positions.push([g.latitude,g.longitude]);state.positions=state.positions.slice(-10);renderTrail();$('gpsAge').textContent='Just now';}else{$('mapLink').href='https://www.openstreetmap.org/';$('mapLink').setAttribute('aria-disabled','true');$('gpsAge').textContent='Waiting for GPS';}
    renderAlarms(status,t);if(status!==state.lastEventStatus){if(state.lastEventStatus)recordEvent(status==='normal'?'Flood status cleared':`Flood status ${status}`,status==='normal'?'Water level is below warning thresholds.':status==='warning'?'Water level threshold or medium float triggered.':'Critical depth or high float triggered.',status);state.lastEventStatus=status;}
    const diag=t.diagnostics||{};$('temperatureValue').textContent=diag.temperatureC==null?'—':fmt(diag.temperatureC,1)+' °C';$('waterDistance').textContent=diag.waterDistanceCm==null?'—':fmt(diag.waterDistanceCm,1)+' cm';$('rainCount').textContent=diag.rainCount==null?'—':Math.round(diag.rainCount).toLocaleString();$('floatSwitchState').textContent=diag.floatSwitchActive==null?'—':diag.floatSwitchActive?'Active':'Inactive';
    $('systemMessage').textContent='Device telemetry received';$('uptimeLabel').textContent='Live connection';
  }
  function capitalize(s){s=String(s||'idle');return s.charAt(0).toUpperCase()+s.slice(1)}
  function renderChart(){const values=state.history;if(!values.length)return;const w=600,h=100,pad=6,min=0,max=8;const pts=values.map((v,i)=>`${pad+(values.length===1?0:i/(values.length-1)*(w-pad*2))},${h-pad-(clamp(v,min,max)-min)/(max-min)*(h-pad*2)}`);const line='M'+pts.join(' L');$('chartLine').setAttribute('d',line);$('chartFill').setAttribute('d',line+` L ${pad+(values.length===1?0:(values.length-1)/(values.length-1)*(w-pad*2))} ${h-pad} L ${pad} ${h-pad} Z`)}
  function renderTrail(){const positions=state.positions;if(positions.length<2)return;const lats=positions.map(p=>p[0]),lons=positions.map(p=>p[1]);const minLat=Math.min(...lats),maxLat=Math.max(...lats),minLon=Math.min(...lons),maxLon=Math.max(...lons);const points=positions.map(p=>{const x=20+(maxLon===minLon?.5:(p[1]-minLon)/(maxLon-minLon)) * 220;const y=145-(maxLat===minLat?.5:(p[0]-minLat)/(maxLat-minLat))*120;return [x,y]});$('trailRoute').setAttribute('d',points.map((p,i)=>(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)).join(' '));const svg=$('trailRoute').parentElement;svg.querySelectorAll('.trail-dynamic').forEach(n=>n.remove());points.slice(0,-1).forEach(p=>{const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',p[0]);c.setAttribute('cy',p[1]);c.setAttribute('r','3');c.setAttribute('class','trail-old trail-dynamic');svg.append(c)});const last=points[points.length-1];const c=document.createElementNS('http://www.w3.org/2000/svg','circle');c.setAttribute('cx',last[0]);c.setAttribute('cy',last[1]);c.setAttribute('r','6');c.setAttribute('class','trail-current trail-dynamic');svg.append(c)}
  function renderAlarms(status,t){const auto=$('autoMode').checked;const vOverride=$('visualOverride').value,aOverride=$('acousticOverride').value;const autoVisual=status!=='normal'&&status!=='waiting',autoAcoustic=status==='critical';const visual=vOverride==='on'?true:vOverride==='off'?false:auto?autoVisual:Boolean(t.alarms.visual);const acoustic=aOverride==='on'?true:aOverride==='off'?false:auto?autoAcoustic:Boolean(t.alarms.acoustic);$('visualLamp').className='lamp '+(visual?'lamp-on-visual':'lamp-off');$('acousticLamp').className='lamp '+(acoustic?'lamp-on-acoustic':'lamp-off');$('visualAlarmText').textContent=visual?'On · visual warning active':'Off · warning indicator';$('acousticAlarmText').textContent=acoustic?'On · acoustic alert active':'Off · critical alert';$('alarmModeLabel').textContent=(vOverride!=='auto'||aOverride!=='auto')?'Manual override':auto?'Automatic mode':'Manual mode';$('alarmNotice').textContent=status==='waiting'?'Waiting for device data.':`Device command logic: visual ${visual?'on':'off'}, acoustic ${acoustic?'on':'off'}.`;
    if($('deviceTone').checked&&acoustic)startTone();else stopTone(); }
  function startTone(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;if(!state.audioContext)state.audioContext=new AC();if(state.audioContext.state==='suspended')state.audioContext.resume();if(state.toneOscillator)return;const osc=state.audioContext.createOscillator(),gain=state.audioContext.createGain();osc.type='sine';osc.frequency.value=880;gain.gain.value=.035;osc.connect(gain);gain.connect(state.audioContext.destination);osc.start();state.toneOscillator={osc,gain};}catch(e){$('alarmNotice').textContent='Browser audio is unavailable. Check sound permissions or use the physical alarm.'}}
  function stopTone(){if(state.toneOscillator){try{state.toneOscillator.osc.stop();state.toneOscillator.osc.disconnect();state.toneOscillator.gain.disconnect()}catch{}state.toneOscillator=null}}
  function showWaiting() {
    state.telemetry=null;state.history=[];state.positions=[];state.events=[];state.lastEventStatus='';renderEvents();
    const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
    set('dataMode','Waiting for device data');set('updatedAt','—');set('overallStatus','Waiting for data');
    set('statusMessage','No device telemetry received yet. Readings will appear when the robot sends data.');
    ['depthSummary','depthValue','depthChange','phValue','doValue','turbValue','batteryVoltage','solarWatts','pitchValue','rollValue','latitude','longitude','satellites','rssi','snr'].forEach(id=>set(id,'—'));
    set('depthTrend','Waiting for readings');['lowState','mediumState','highState'].forEach(id=>set(id,'—'));
    ['phState','doState','turbState','chargeState','stabilityState'].forEach(id=>set(id,'Waiting'));
    set('mpptStatus','Waiting for readings');set('batteryPercent','—');set('alarmModeLabel','Waiting for data');
    set('visualAlarmText','Waiting for device data');set('acousticAlarmText','Waiting for device data');
    set('alarmNotice','Alarm status will appear when device telemetry is received.');
    set('temperatureValue','—');set('waterDistance','—');set('rainCount','—');set('floatSwitchState','—');
    set('systemMessage','Waiting for device telemetry');set('uptimeLabel','No device data yet');set('gpsAge','—');
    $('connection').className='connection offline';$('connection').lastElementChild.textContent='Waiting for data';
    $('statusBanner').className='status-banner status-waiting';$('depthGauge').className='depth-gauge status-waiting';
    $('depthGauge').setAttribute('aria-valuenow','0');$('depthGauge').setAttribute('aria-valuetext','Waiting for device data');
    $('gaugeWater').style.height='0%';$('chartLine').setAttribute('d','');$('chartFill').setAttribute('d','');
    $('trailRoute').setAttribute('d','');$('trailRoute').parentElement.querySelectorAll('.trail-dynamic').forEach(n=>n.remove());
    $('batteryFill').style.width='0%';$('batteryProgress').style.width='0%';$('batteryMeter').setAttribute('aria-valuenow','0');
    $('phMarker').style.left='0%';$('doMarker').style.left='0%';$('turbMarker').style.left='0%';$('levelBubble').style.transform='translate(0,0)';
    ['lowDot','mediumDot','highDot'].forEach(id=>$(id).className='sensor-dot');
    $('visualLamp').className='lamp lamp-off';$('acousticLamp').className='lamp lamp-off';
    $('mapLink').href='https://www.openstreetmap.org/';$('mapLink').setAttribute('aria-disabled','true');
  }
  function connectTelemetry(){const poll=async()=>{try{const response=await fetch('/api/telemetry',{method:'GET',cache:'no-store',headers:{Accept:'application/json'}});if(!response.ok)throw new Error('Telemetry API returned HTTP '+response.status);const data=await response.json();if(data.type==='status'||data.deviceOnline===false){$('connection').className='connection offline';$('connection').lastElementChild.textContent=state.telemetry?'Device offline · holding last reading':'Waiting for device';if(!state.telemetry)showWaiting();}else if((data.type==='telemetry'&&data.telemetry)||(data.stationId||data.water||data.diagnostics)){state.demo=false;$('connection').className='connection online';$('connection').lastElementChild.textContent='Device online';const t=normalize(data);state.telemetry=t;render(t);$('mapLink').removeAttribute('aria-disabled');}else{throw new Error('Unexpected telemetry response');}}catch(err){console.error('Telemetry polling error:',err);$('connection').className='connection offline';$('connection').lastElementChild.textContent='API unavailable · retrying';if(!state.telemetry)showWaiting();}finally{setTimeout(poll,2500);}};poll();}
  function cameraRetry(){
    const video=$('cameraVideo');
    const placeholder=$('cameraPlaceholder');
    const help=$('cameraHelp');
    const setState=(label,online=false)=>{$('cameraState').className='camera-state '+(online?'online':'offline');$('cameraState').innerHTML='<i></i> '+label;};
    if(state.cameraHls){state.cameraHls.destroy();state.cameraHls=null;}
    video.pause();video.removeAttribute('src');video.load();video.hidden=true;
    placeholder.hidden=false;setState('Connecting');$('cameraClock').textContent='Connecting…';
    help.textContent='Connecting to the local MediaMTX HLS stream…';
    let settled=false;
    const fail=(message='Could not reach the CCTV stream. Check that VLC and MediaMTX are running.')=>{
      if(settled)return;settled=true;video.hidden=true;placeholder.hidden=false;setState('Offline');$('cameraClock').textContent='No signal';help.textContent=message;
    };
    const ready=()=>{
      video.hidden=false;placeholder.hidden=true;setState('Connected',true);$('cameraClock').textContent='Live · '+nowTime();
    };
    video.onplaying=ready;video.onerror=()=>fail();
    const streamUrl='/cctv/index.m3u8';
    if(window.Hls&&window.Hls.isSupported()){
      const hls=new window.Hls({enableWorker:true,lowLatencyMode:true});
      state.cameraHls=hls;
      hls.on(window.Hls.Events.MANIFEST_PARSED,()=>{
        video.hidden=false;placeholder.hidden=true;
        video.play().catch(()=>{setState('Ready · press play',true);$('cameraClock').textContent='Ready';});
      });
      hls.on(window.Hls.Events.ERROR,(_event,data)=>{if(data.fatal)fail();});
      hls.loadSource(streamUrl);hls.attachMedia(video);
    }else if(video.canPlayType('application/vnd.apple.mpegurl')){
      video.src=streamUrl;
      video.addEventListener('loadedmetadata',()=>{
        video.hidden=false;placeholder.hidden=true;
        video.play().catch(()=>{setState('Ready · press play',true);$('cameraClock').textContent='Ready';});
      },{once:true});
    }else{
      fail('This browser cannot play HLS video. Try an updated Chrome, Edge, or Safari browser.');
    }
    const timeout=setTimeout(()=>{if(video.hidden)fail('No video received. Make sure the VLC relay and MediaMTX are both running.')},10000);
    video.addEventListener('playing',()=>clearTimeout(timeout),{once:true});
  }
  $('retryCamera').addEventListener('click',cameraRetry);$('fullscreenBtn').addEventListener('click',async()=>{const target=$('cameraFrame');try{if(document.fullscreenElement)await document.exitFullscreen();else if(target.requestFullscreen)await target.requestFullscreen();else{$('alarmNotice').textContent='Full screen is not supported by this browser.'}}catch{$('alarmNotice').textContent='Could not open full screen. Check browser permissions.'}});
  ['autoMode','visualOverride','acousticOverride','deviceTone'].forEach(id=>$(id).addEventListener('change',()=>{if(state.telemetry)renderAlarms(statusFor(state.telemetry),state.telemetry)}));$('clearEvents').addEventListener('click',()=>{state.events=[];renderEvents()});$('themeBtn').addEventListener('click',()=>{const root=document.documentElement;const current=root.dataset.theme||(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');root.dataset.theme=current==='light'?'dark':'light';$('themeBtn').textContent=root.dataset.theme==='light'?'☼':'◐';localStorage.setItem('armor-theme',root.dataset.theme)});
  try{const saved=localStorage.getItem('armor-theme');if(saved)document.documentElement.dataset.theme=saved}catch{}
  window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();state.installPrompt=e;$('installBtn').hidden=false});$('installBtn').addEventListener('click',async()=>{if(!state.installPrompt)return;state.installPrompt.prompt();await state.installPrompt.userChoice;state.installPrompt=null;$('installBtn').hidden=true});if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('/service-worker.js').catch(()=>{}));
  showWaiting();connectTelemetry();cameraRetry();state.cameraRetryTimer=setInterval(()=>{if($('cameraVideo').hidden)cameraRetry()},10000);
})();

;(()=>{
  const btn=document.getElementById('menuBtn'),menu=document.getElementById('logoMenu');
  if(!btn||!menu)return;
  const items=()=>[...menu.querySelectorAll('[role="menuitem"]')];
  const open=()=>{menu.hidden=false;btn.setAttribute('aria-expanded','true');const f=items()[0];if(f)f.focus()};
  const close=(refocus)=>{menu.hidden=true;btn.setAttribute('aria-expanded','false');if(refocus)btn.focus()};
  btn.addEventListener('click',e=>{e.stopPropagation();menu.hidden?open():close(true)});
  document.addEventListener('click',e=>{if(!menu.hidden&&!menu.contains(e.target)&&e.target!==btn)close(false)});
  menu.addEventListener('click',e=>{
    const it=e.target.closest('[role="menuitem"]');if(!it)return;
    if(it.dataset.action==='theme'){document.getElementById('themeBtn').click();return}
    const t=document.getElementById(it.dataset.target);close(false);
    if(t){const card=t.closest('section,article')||t;card.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})}
  });
  document.addEventListener('keydown',e=>{
    if(menu.hidden)return;
    if(e.key==='Escape'){close(true);return}
    const list=items(),i=list.indexOf(document.activeElement);
    if(e.key==='ArrowDown'){e.preventDefault();list[(i+1)%list.length].focus()}
    else if(e.key==='ArrowUp'){e.preventDefault();list[(i-1+list.length)%list.length].focus()}
    else if(e.key==='Home'){e.preventDefault();list[0].focus()}
    else if(e.key==='End'){e.preventDefault();list[list.length-1].focus()}
    else if(e.key==='Tab'){close(false)}
  });
})();
