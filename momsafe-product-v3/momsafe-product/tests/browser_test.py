from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import subprocess,sys,os,time,urllib.request,json
ROOT=Path(__file__).resolve().parent.parent
URL="http://127.0.0.1:8001"
screens=ROOT/"docs/screenshots";screens.mkdir(exist_ok=True)
def expect_stage(page,testid):expect(page.get_by_test_id(testid)).to_be_visible(timeout=10000)
def snap(page,name):
    page.evaluate("window.scrollTo(0,0)");page.wait_for_timeout(180);page.screenshot(path=str(screens/name),full_page=True)
def onboarding(page,lang,i):
    page.goto(URL)
    expect_stage(page,"language-"+lang)
    page.get_by_test_id("language-"+lang).click()
    if lang=="en":snap(page,"01-language.png")
    page.get_by_test_id("continue").click()
    expect_stage(page,"adult-yes")
    page.get_by_role("checkbox").check();page.get_by_test_id("adult-yes").click();page.get_by_test_id("continue").click()
    expect_stage(page,"mobile")
    page.get_by_test_id("mobile").fill(f"000000{i:04d}")
    page.get_by_test_id("send-code").click()
    expect_stage(page,"test-code")
    code=page.get_by_test_id("test-code").inner_text()
    page.get_by_test_id("otp").fill(code);page.get_by_test_id("verify").click()
    for step in ["contact","address","about","pregnancy","health"]:
        expect_stage(page,"form-"+step)
        if lang=="en" and step=="address":
            page.reload();expect_stage(page,"form-address") # actual persisted resume
        page.get_by_role("button",name="Fill fictional example").click()
        if lang=="en" and step=="pregnancy":snap(page,"02-pregnancy.png")
        page.get_by_test_id("continue").click()
    expect_stage(page,"finish")
    page.get_by_test_id("finish").click()
    expect_stage(page,"mobile-nav-today" if page.viewport_size["width"]<700 else "nav-today")
    expect(page.get_by_text("Ananya (fictional)",exact=True)).to_be_visible()
    assert page.evaluate("document.documentElement.lang")==lang
    assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth"),"horizontal overflow "+lang
def run():
 server=subprocess.Popen([sys.executable,"-m","uvicorn","backend.main:app","--host","127.0.0.1","--port","8001","--no-access-log"],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 try:
    for _ in range(60):
        try:
            with urllib.request.urlopen(URL+"/api/health",timeout=1) as r:
                if r.status==200:break
        except Exception:time.sleep(.2)
    else:raise RuntimeError("server unavailable")
    with sync_playwright() as p:
      opts={"headless":True,"args":["--no-sandbox"]}
      if os.getenv("CHROMIUM_PATH"):opts["executable_path"]=os.environ["CHROMIUM_PATH"]
      elif Path('/tmp/chromium').is_file():opts["executable_path"]="/tmp/chromium"
      browser=p.chromium.launch(**opts)
      for idx,lang in enumerate(["en","te","hi","ta","kn","ml"],500):
        context=browser.new_context(viewport={"width":1400,"height":920},accept_downloads=True)
        page=context.new_page();page.set_default_timeout(8000)
        errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
        onboarding(page,lang,idx)
        if lang=="en":
          snap(page,"03-today.png")
          expect(page.get_by_test_id("weather-status")).to_have_text("Location permission not granted.")
          page.get_by_role("button",name="Add",exact=True).click()
          page.get_by_label("Name",exact=True).fill("Fictional calendar appointment")
          page.get_by_role("button",name="Save reminder").click()
          expect(page.get_by_text("Fictional calendar appointment",exact=True).first).to_be_visible()
          with page.expect_download() as d:page.get_by_role("link",name="Add to calendar").click()
          assert d.value.suggested_filename=="momsafe-fictional-reminder.ics"
          assert "Fictional calendar appointment" not in Path(d.value.path()).read_text()
          snap(page,"11-calendar.png")
          page.get_by_test_id("mood-worried").click()
          page.get_by_label("Symptoms or concerns",exact=False).fill("I have severe headache")
          page.get_by_test_id("save-checkin").click()
          expect(page.get_by_text("UNVERIFIED",exact=False).first).to_be_visible()
          page.get_by_test_id("nav-talk").click()
          page.get_by_role("button",name="What is my recorded due date?",exact=True).click()
          expect(page.get_by_test_id("reply-record")).to_be_visible()
          expect(page.get_by_text("Your saved fictional records",exact=True)).to_be_visible()
          snap(page,"08-record-retrieval.png")
          page.get_by_test_id("chat-input").fill("How do I uplod a report?")
          page.get_by_test_id("send-message").click()
          expect(page.get_by_test_id("reply-clarify")).to_be_visible()
          page.get_by_test_id("reply-clarify").get_by_role("button",name="How do I upload a report?",exact=True).click()
          expect(page.get_by_test_id("guide-source")).to_have_attribute("href","/momsafe-app-guide.pdf#page=2")
          snap(page,"09-source-retrieval.png")
          page.evaluate("""() => {
            Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{name:'Remote fake',lang:'en-IN',localService:false}],cancel:()=>{},speak:()=>{window.unexpectedSpeech=true}}});
          }""")
          page.get_by_role("button",name="Read this reply").click()
          expect(page.get_by_text("No local voice installed for this language.",exact=False)).to_be_visible()
          assert page.evaluate("window.unexpectedSpeech!==true")
          page.evaluate("""() => {
            Object.defineProperty(window,'SpeechSynthesisUtterance',{configurable:true,value:class {constructor(text){this.text=text}}});
            Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{getVoices:()=>[{name:'Remote fake',lang:'en-IN',localService:false},{name:'Local fake',lang:'en-IN',localService:true}],cancel:()=>{},speak:u=>{window.usedLocalVoice=u.voice.localService}}});
          }""")
          page.get_by_role("button",name="Read this reply").click()
          expect(page.get_by_text("Playing with an installed local voice.",exact=True)).to_be_visible()
          assert page.evaluate("window.usedLocalVoice===true")
          page.get_by_role("button",name="Stop",exact=True).click()
          page.get_by_test_id("chat-input").fill("Can you diagnose me?")
          page.get_by_test_id("send-message").click()
          expect(page.get_by_text("I don’t have approved guidance",exact=False)).to_be_visible()
          # Simulated browser local-only speech APIs: no real microphone or voice provider.
          page.evaluate("""() => {Object.defineProperty(window,'SpeechRecognition',{value:undefined,configurable:true})}""")
          page.get_by_test_id("local-voice").click()
          expect(page.get_by_test_id("voice-status")).to_contain_text("On-device speech is unavailable")
          page.evaluate("""() => {
              Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:class {
                static async available(o){window.momsafeVoiceOptions=o;return 'available'}
                get processLocally(){return this.local===true}
                set processLocally(v){this.local=v}
                start(){window.momsafeVoiceStarted={local:this.processLocally,lang:this.lang};this.onstart?.();setTimeout(()=>{this.onerror?.({error:'not-allowed'});this.onend?.()},30)}
                abort(){this.onend?.()}
              }});
          }""")
          page.get_by_test_id("local-voice").click()
          expect(page.get_by_test_id("voice-status")).to_contain_text("Microphone permission denied")
          page.evaluate("""() => {
             Object.defineProperty(window,'SpeechRecognition',{configurable:true,value:class {
               static async available(o){window.momsafeVoiceOptions=o;return 'available'}
               get processLocally(){return this.local===true}
               set processLocally(v){this.local=v}
               start(){window.momsafeVoiceStarted={local:this.processLocally,lang:this.lang};this.onstart?.();setTimeout(()=>{const r=[{transcript:'Fictional voice test'}];r.isFinal=true;this.onresult?.({results:[r]});this.onend?.()},30)}
               abort(){this.onend?.()}
             }});
          }""")
          page.get_by_test_id("local-voice").click()
          expect(page.get_by_test_id("transcript")).to_have_value("Fictional voice test")
          assert page.evaluate("window.momsafeVoiceStarted.local===true && window.momsafeVoiceStarted.lang==='en-IN' && window.momsafeVoiceOptions.processLocally===true")
          expect(page.get_by_test_id("chat-input")).to_have_value("")
          snap(page,"12-local-transcript.png")
          page.get_by_role("button",name="Discard").click()
          page.get_by_role("button",name="Try voice transcript").click()
          expect_stage(page,"transcript")
          page.get_by_role("button",name="Confirm transcript").click()
          page.get_by_test_id("send-message").click()
          expect(page.get_by_text("UNVERIFIED",exact=False).first).to_be_visible()
          snap(page,"04-talk.png")
          page.get_by_test_id("nav-help").click();expect(page.get_by_text("108 ambulance")).to_be_visible()
          snap(page,"05-help.png")
          page.get_by_test_id("nav-reports").click()
          page.get_by_label("Fictional PDF").set_input_files(ROOT/"fixtures"/"sample-report.pdf")
          page.get_by_role("button",name="Extract fields").click()
          expect(page.get_by_label("Haemoglobin",exact=False)).to_have_value("11.4")
          expect(page.get_by_role("button",name="11.4 g/dL · page 1 · PDF text")).to_be_visible()
          page.get_by_role("button",name="Confirm values").click()
          expect(page.get_by_text("Reviewed",exact=True)).to_be_visible()
          with page.expect_download() as d:page.get_by_role("button",name="Export visit summary").click()
          assert d.value.suggested_filename=="fictional-visit-summary.txt"
          page.get_by_test_id("nav-talk").click()
          # Protect against application giving a false response when connectivity is lost.
          context.set_offline(True)
          page.get_by_test_id("chat-input").fill("A fictional question")
          page.get_by_test_id("send-message").click()
          expect(page.get_by_text("Connection unavailable",exact=False)).to_be_visible()
          page.get_by_test_id("nav-help").click();expect(page.get_by_text("108 ambulance")).to_be_visible()
          page.wait_for_function("navigator.serviceWorker.controller !== null")
          page.reload();expect(page.get_by_text("108",exact=False).first).to_be_visible()
          context.set_offline(False)
          page.reload();expect_stage(page,"nav-today")
          page.route("**/api/weather",lambda route:route.fulfill(json={"status":"choose_demo_city"} if route.request.method=="GET" else {"status":"available","city":"Hyderabad, India","source":"FICTIONAL provider test","observed_at":"2026-12-25T01:00:00+00:00","temperature_c":25,"feels_like_c":26,"humidity_percent":54,"precipitation_mm":0,"pm25_ug_m3":16.2,"us_epa_category":2}))
          page.get_by_test_id("nav-talk").click()
          page.get_by_test_id("nav-today").click()
          page.get_by_role("button",name="Fetch city weather").click()
          expect(page.get_by_text("US EPA category: 2 (not India AQI)")).to_be_visible()
          assert page.locator(".weather-reading").evaluate("(el)=>getComputedStyle(el).display==='grid'")
          snap(page,"13-weather-mocked.png")
          page.unroute("**/api/weather")
          page.get_by_test_id("nav-settings").click()
          with page.expect_download() as d:page.get_by_role("button",name="Export data").click()
          assert d.value.suggested_filename=="momsafe-fictional-data.json"
          page.on("dialog",lambda d:d.accept());page.get_by_role("button",name="Delete account").click()
          expect_stage(page,"language-en")
        else:
          snap(page,f"06-{lang}-today.png")
          page.get_by_test_id("nav-talk").click()
          page.locator(".quick-questions button").first.click()
          expect(page.get_by_test_id("reply-record")).to_be_visible()
          assert page.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
        assert not errors,errors
        print("Browser onboarding passed:",lang,flush=True)
        context.close()
      mobile=browser.new_context(viewport={"width":390,"height":844},is_mobile=True,device_scale_factor=1,has_touch=True)
      q=mobile.new_page();onboarding(q,"en",600)
      snap(q,"07-mobile-today.png")
      q.get_by_role("button",name="Menu").click();q.get_by_test_id("nav-settings").click();expect(q.get_by_role("heading",name="Settings")).to_be_visible()
      assert q.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
      q.get_by_test_id("mobile-nav-talk").click()
      q.get_by_role("button",name="What is my recorded due date?",exact=True).click()
      expect(q.get_by_test_id("reply-record")).to_be_visible()
      assert q.evaluate("document.documentElement.scrollWidth<=window.innerWidth")
      snap(q,"10-mobile-retrieval.png")
      print("Mobile layout onboarding, navigation, settings and record retrieval passed.",flush=True)
      browser.close()
 finally:
    server.terminate()
    try:server.wait(timeout=5)
    except subprocess.TimeoutExpired:server.kill()
if __name__=="__main__":run()
