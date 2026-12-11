from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit
import functools, threading, json, os, tempfile
from playwright.sync_api import sync_playwright
W=Path(__file__).resolve().parents[2]
OUT=Path(os.environ.get('RSSOL_DEMO_VISUAL_OUTPUT', tempfile.mkdtemp(prefix='rssol-demo-ui-')))
OUT.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not (Path(self.directory)/self.path.split('?',1)[0].strip('/')).is_file(): self.path='/index.html'
        return super().do_GET()
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(W/'dist')))
threading.Thread(target=server.serve_forever,daemon=True).start()
origin='http://127.0.0.1:'+str(server.server_port)
state={'revision':2,'employeeRevision':None,'resetCount':0,'exchanges':0,'eligible':True,'lastOperationId':None}
errors=[];requests=[]
def fixture(route):
    request=route.request; path=urlsplit(request.url).path.removeprefix('/api/'); employee=request.headers.get('authorization')=='Bearer synthetic-staff'; method=request.method
    requests.append((method,path,'employee' if employee else 'owner'))
    position='STAFF' if employee else 'OWNER'; userId=101 if employee else 12
    status=200;data=[]
    store={'storeId':7,'name':'알솔 시연 카페','position':position,'storeCode':'DEMOCAFE','employmentStatus':'HIRED'}
    demo={'enabled':True,'eligible':state['eligible'],'canCreate':False,'canReset':True,'storeId':7,'storeName':store['name'],'seedVersion':'alsol-cafe-v1','revision':state['revision'],'anchorDate':'2026-12-12','historyMonth':'2026-12','locationConfigured':False,'lastOperationId':state['lastOperationId'],'summary':{'staffCount':6,'workShiftCount':43,'attendanceCount':30},'personas':[{'memberId':201,'userId':101,'name':'김서아 (시연)'},{'memberId':202,'userId':102,'name':'이민준 (시연)'}]}
    if employee and state['employeeRevision']!=state['revision']:
        route.fulfill(status=401,json={'message':'시연이 초기화됐습니다.'});return
    if path=='demo/status':data={'data':demo}
    elif path=='demo/reset':
        body=request.post_data_json
        assert body['confirmation']=='알솔 데모 초기화' and body['expectedStoreId']==7 and body['expectedRevision']==state['revision']
        state['resetCount']+=1;state['revision']+=1;state['lastOperationId']=body['operationId'];data={'data':dict(demo,revision=state['revision'],lastOperationId=state['lastOperationId'])}
    elif path=='demo/personas/201/login-code':data={'data':{'code':'demo_exchange_abcdefghijklmnopqrstuvwxyz123456','storeId':7,'memberId':201,'name':'김서아 (시연)','expiresAt':'2026-12-12T04:30:00Z'}}
    elif path=='demo/exchange':
        assert 'authorization' not in request.headers
        state['exchanges']+=1;state['employeeRevision']=state['revision'];data={'data':{'accessToken':'synthetic-staff','refreshToken':None,'userId':101,'role':'STAFF','storeId':7,'expiresIn':1800}}
    elif path=='auth/me':data={'userId':userId,'activeStoreId':7,'position':position,'employmentStatus':'HIRED'}
    elif path in ['mypage/active-store','mypage/owner/store']:data=store
    elif path.endswith('/stores'):data=[store]
    elif path.endswith('/profile'):data={'userId':userId,'username':'김서아 (시연)' if employee else '이사장','position':position,'email':'demo@example.invalid','profileImageUrl':None}
    elif path=='attendance/today':data={'storeId':7,'attendanceId':None,'workDate':'2026-12-12','status':'SCHEDULED','isCheckedIn':False,'isCheckedOut':False,'checkInTime':None,'checkOutTime':None}
    elif path=='todos':data={'storeId':7,'date':'2026-12-12','userId':userId,'position':position,'storeTodos':[],'personalTodos':[],'handoverTodos':[]}
    elif path.startswith('schedules/'):data=[]
    elif path=='auth/logout':data={}
    route.fulfill(status=status,json=data)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('RSSOL_VISUAL_CHROME'),args=['--no-sandbox'])
    context=browser.new_context(viewport={'width':430,'height':932},locale='ko-KR',timezone_id='Asia/Seoul')
    context.route('**/*',lambda route: route.continue_() if route.request.url.startswith(origin+'/') or route.request.url=='about:blank' else route.abort())
    context.route('**/api/**',fixture)
    owner=context.new_page();owner.on('pageerror',lambda e: errors.append(str(e)))
    owner.goto(origin+'/login');owner.evaluate("localStorage.setItem('accessToken','synthetic-owner');localStorage.setItem('refreshToken','synthetic-owner-refresh');localStorage.setItem('userId','12')")
    owner.goto(origin+'/owner');owner.get_by_role('button',name='시연 데이터 초기화',exact=True).wait_for()
    owner.locator('.demo-panel').scroll_into_view_if_needed();owner.locator('.demo-panel').screenshot(path=str(OUT/'owner-panel.png'))
    with owner.expect_popup() as popup_info: owner.get_by_role('button',name='직원 화면 열기').click()
    staff=popup_info.value;staff.on('pageerror',lambda e:errors.append(str(e)));staff.wait_for_url('**/employee',timeout=15000)
    staff.get_by_text('직원 시연 · 가상 계정',exact=True).wait_for()
    assert staff.evaluate('location.hash')==''
    assert staff.evaluate("sessionStorage.getItem('accessToken')")=='synthetic-staff'
    assert staff.evaluate("localStorage.getItem('accessToken')")=='synthetic-owner'
    assert owner.evaluate("sessionStorage.getItem('accessToken')") is None
    assert owner.evaluate("localStorage.getItem('refreshToken')")=='synthetic-owner-refresh'
    staff.screenshot(path=str(OUT/'employee-tab.png'))
    owner.bring_to_front();owner.get_by_role('button',name='시연 데이터 초기화',exact=True).click()
    dialog=owner.get_by_role('dialog',name='시연 데이터 초기화');dialog.wait_for()
    assert owner.get_by_role('button',name='초기화하기',exact=True).is_disabled()
    owner.set_viewport_size({'width':360,'height':800});dialog.screenshot(path=str(OUT/'reset-confirmation.png'))
    assert owner.evaluate('document.documentElement.scrollWidth <= innerWidth')
    owner.get_by_label('시연 확인 문구').fill('알솔 데모 초기화')
    owner.get_by_role('button',name='초기화하기',exact=True).click()
    owner.get_by_role('button',name='시연 데이터 초기화',exact=True).wait_for()
    assert state['resetCount']==1
    staff.goto(origin+'/employee/calendar');staff.wait_for_url('**/demo/session',timeout=12000)
    assert staff.evaluate("sessionStorage.getItem('accessToken')") is None
    assert staff.evaluate("sessionStorage.getItem('rssol.demo.tab.v1')")=='true'
    assert owner.evaluate("localStorage.getItem('accessToken')")=='synthetic-owner'
    state['eligible']=False;owner.reload();owner.get_by_role('heading',name='오늘의 근무').wait_for()
    assert owner.locator('.demo-panel').count()==0
    native=context.new_page();native.add_init_script("window.ReactNativeWebView={postMessage(){throw new Error('native demo must not send auth')}}")
    native.goto(origin+'/demo/session#code=demo_exchange_abcdefghijklmnopqrstuvwxyz123456')
    native.get_by_text('직원 시연은 일반 브라우저에서 열어 주세요.',exact=False).wait_for()
    assert state['exchanges']==1
    assert errors==[],errors
    assert state['resetCount']==1
    output={'checks':['owner panel and data counts','typed confirmation','360px dialog without horizontal overflow','one reset POST','separate employee tab and private sessionStorage','fragment erased','no owner Authorization on exchange','reset invalidates employee session without owner fallback','ordinary-store panel hidden','native WebView exchange blocked'],'browserErrors':errors,'resetPosts':state['resetCount'],'exchanges':state['exchanges'],'scope':'Synthetic HTTP fixtures only; this check does not establish live AWS deployment or data reset.'}
    (OUT/'browser-check.json').write_text(json.dumps(output,ensure_ascii=False,indent=2))
    print(json.dumps(output,ensure_ascii=False))
    browser.close()
server.shutdown()
