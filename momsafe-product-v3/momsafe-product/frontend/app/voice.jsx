"use client";
import React,{useEffect,useRef,useState} from 'react';
import {Mic,Square,Volume2} from 'lucide-react';
const locales={en:'en-IN',te:'te-IN',hi:'hi-IN',ta:'ta-IN',kn:'kn-IN',ml:'ml-IN'};
// Fail closed: no server ASR, unprefixed or prefixed legacy fallback, or automatic downloads.
export function VoiceInput({lang,onTranscript,disabled}){
 const [status,setStatus]=useState(''),[active,setActive]=useState(false);
 const current=useRef(null),generation=useRef(0),timer=useRef(null);
 const cancel=()=>{generation.current++;clearTimeout(timer.current);const rec=current.current;current.current=null;if(rec)try{rec.abort()}catch{};setActive(false)};
 useEffect(()=>()=>{generation.current++;clearTimeout(timer.current);const rec=current.current;current.current=null;if(rec)try{rec.abort()}catch{}},[lang]);
 useEffect(()=>{setActive(false);setStatus('')},[lang]);
 async function start(){
  const g=++generation.current;setActive(true);setStatus('Checking the installed on-device language…');
  const R=window.SpeechRecognition;
  if(!R||typeof R.available!=='function'||!('processLocally' in R.prototype)){setActive(false);setStatus('On-device speech is unavailable on this browser. Type or use the scripted test instead.');return}
  let rec;
  try{
    const locale=locales[lang],availability=await R.available({langs:[locale],processLocally:true});
    if(g!==generation.current)return;
    if(availability!=='available'){setStatus('An installed on-device language pack is unavailable. Type instead; no cloud recognition is used.');setActive(false);return}
    rec=new R();rec.processLocally=true;
    if(rec.processLocally!==true)throw Error('Local recognition not assured');
    current.current=rec;rec.lang=locale;rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=1;
    rec.onstart=()=>{if(g===generation.current)setStatus('Listening for fictional speech. Stop anytime.')};
    rec.onresult=e=>{if(g!==generation.current)return;const text=Array.from(e.results).filter(r=>r.isFinal).map(r=>r[0].transcript).join(' ').trim().slice(0,1500);if(text){onTranscript(text);setStatus('Review the transcript before sending.')}else setStatus('No final transcript. Try again or type.')};
    rec.onerror=e=>{if(g===generation.current)setStatus(e.error==='not-allowed'?'Microphone permission denied. Type instead.':'On-device recognition failed. Type instead. No cloud fallback.')};
    rec.onend=()=>{if(g===generation.current){clearTimeout(timer.current);current.current=null;setActive(false)}};
    rec.start();timer.current=setTimeout(()=>{if(g===generation.current){cancel();setStatus('Listening stopped. Type or try again.')}},30000);
  }catch{if(g===generation.current){cancel();setStatus('On-device speech unavailable. Type instead. No cloud fallback.')}}
 }
 return <div className="voice-input"><button type="button" className="button outline" data-testid="local-voice" disabled={disabled} onClick={active?()=>{cancel();setStatus('Listening cancelled. Nothing was sent.')}:start}>{active?<Square size={18}/>:<Mic size={18}/>} {active?'Cancel listening':'Speak on this device'}</button><small>Optional · fictional speech only. Requires an installed language pack; no audio is uploaded by MomSafe.</small>{status&&<p role="status" data-testid="voice-status">{status}</p>}</div>
}
export function LocalRead({lang,text}){
 const [status,setStatus]=useState('');
 useEffect(()=>()=>{try{window.speechSynthesis?.cancel()}catch{}},[lang]);
 function read(){
  try{
   const synth=window.speechSynthesis;
   const voices=synth?.getVoices()||[];
   const language=locales[lang];
   const voice=voices.find(v=>v.localService===true&&v.lang.toLowerCase()===language.toLowerCase())||voices.find(v=>v.localService===true&&v.lang.toLowerCase().split('-')[0]===lang);
   if(!voice){setStatus('No local voice installed for this language. Read the displayed text instead.');return}
   const utterance=new SpeechSynthesisUtterance(text);utterance.voice=voice;utterance.lang=voice.lang;
   synth.cancel();utterance.onerror=()=>setStatus('Local playback unavailable.');synth.speak(utterance);setStatus('Playing with an installed local voice.');
  }catch{setStatus('Local audio playback unavailable.')}
 }
 return <div className="read-reply"><button type="button" className="text-button" onClick={read}><Volume2 size={16}/> Read this reply</button><button type="button" className="text-button" onClick={()=>{window.speechSynthesis?.cancel();setStatus('Playback stopped.')}}>Stop</button>{status&&<small role="status">{status}</small>}</div>
}
