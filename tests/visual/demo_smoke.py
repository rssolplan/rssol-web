from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit
import functools, threading, json, os, tempfile, re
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
state={'revision':2,'employeeRevision':None,'resetCount':0,'exchanges':0,'eligible':True,'lastOperationId':None,'newCreated':False,'bootstrapCount':0,'resetPinConfigured':True,'demoStatusError':0}
FAKE_PIN='6841'  # Unrelated synthetic value. Never use an operational reset password in fixtures.
errors=[];requests=[]
def fixture(route):
    request=route.request; path=urlsplit(request.url).path.removeprefix('/api/'); employee=request.headers.get('authorization')=='Bearer synthetic-staff'; method=request.method
    newcomer=request.headers.get('authorization')=='Bearer synthetic-new'; legacy=request.headers.get('authorization')=='Bearer synthetic-legacy'; unregistered=legacy or newcomer and not state['newCreated']
    requests.append((method,path,'employee' if employee else 'new-owner' if newcomer else 'owner'))
    position='STAFF' if employee else 'GUEST' if unregistered else 'OWNER'; userId=101 if employee else 44 if legacy else 32 if newcomer else 12
    status=200;data=[]
    store={'storeId':7,'name':'요거트월드 마포점','position':position,'storeCode':'DEMOCAFE','employmentStatus':'HIRED','address':'서울특별시 마포구 도화길 27, 1층','phoneNumber':None}
    demo={'enabled':True,'eligible':state['eligible'],'canCreate':unregistered,'canReset':not unregistered and state['resetPinConfigured'],'resetPinConfigured':state['resetPinConfigured'],'resetPinRequired':True,'storeId':None if unregistered else 7,'storeName':store['name'],'seedVersion':'alsol-cafe-v1','revision':state['revision'],'anchorDate':None if unregistered else '2026-12-12','historyMonth':'2026-12','locationConfigured':False,'lastOperationId':state['lastOperationId'],'summary':None if unregistered else {'staffCount':6,'workShiftCount':43,'attendanceCount':30},'personas':[] if unregistered else [{'memberId':201,'userId':101,'name':'김서아 (시연)'},{'memberId':202,'userId':102,'name':'이민준 (시연)'}]}
    if employee and state['employeeRevision']!=state['revision']:
        route.fulfill(status=401,json={'message':'시연이 초기화됐습니다.'});return
    if path=='demo/status':
        if state['demoStatusError']:
            route.fulfill(status=state['demoStatusError'],json={'message':'시연 API를 사용할 수 없습니다.'});return
        data={'data':demo}
    elif path=='demo/bootstrap':
        body=request.post_data_json
        assert newcomer and unregistered and set(body)=={'operationId','confirmation'} and body['confirmation']=='알솔 데모 생성'
        state['newCreated']=True;state['bootstrapCount']+=1
        data={'data':dict(demo,canCreate=False,canReset=True,storeId=7,lastOperationId=body['operationId'])}
    elif path=='demo/reset':
        body=request.post_data_json
        assert body['confirmation']=='알솔 데모 초기화' and body['expectedStoreId']==7 and body['expectedRevision']==state['revision']
        if body.get('pin')!=FAKE_PIN:
            route.fulfill(status=403,json={'success':False,'message':'비밀번호가 맞지 않아요.','error':'DEMO_RESET_PIN_INVALID','data':None});return
        state['resetCount']+=1;state['revision']+=1;state['lastOperationId']=body['operationId'];data={'data':dict(demo,revision=state['revision'],lastOperationId=state['lastOperationId'])}
    elif path=='demo/personas/201/login-code':data={'data':{'code':'demo_exchange_abcdefghijklmnopqrstuvwxyz123456','storeId':7,'memberId':201,'name':'김서아 (시연)','expiresAt':'2026-12-12T04:30:00Z'}}
    elif path=='demo/exchange':
        assert 'authorization' not in request.headers
        state['exchanges']+=1;state['employeeRevision']=state['revision'];data={'data':{'accessToken':'synthetic-staff','refreshToken':None,'userId':101,'role':'STAFF','storeId':7,'expiresIn':1800}}
    elif path=='auth/me':data={'userId':userId,'activeStoreId':None if unregistered else 7,'position':position,'employmentStatus':None if unregistered else 'HIRED'}
    elif path=='mypage/active-store/7' and method=='PATCH':data=dict(store,position='OWNER')
    elif path in ['mypage/active-store','mypage/owner/store']:data=store
    elif path.endswith('/stores'):data=[store]
    elif path.endswith('/profile'):data={'userId':userId,'username':'김서아 (시연)' if employee else '이사장','position':position,'email':'demo@example.invalid','profileImageUrl':None,'businessRegistrationNumber':None}
    elif path=='attendance/today':data={'storeId':7,'attendanceId':None,'workDate':'2026-12-12','status':'SCHEDULED','isCheckedIn':False,'isCheckedOut':False,'checkInTime':None,'checkOutTime':None}
    elif path=='todos':data={'storeId':7,'date':'2026-12-12','userId':userId,'position':position,'storeTodos':[],'personalTodos':[],'handoverTodos':[]}
    elif path.startswith('schedules/'):data=[]
    elif path=='auth/logout':data={}
    route.fulfill(status=status,json=data)
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('RSSOL_VISUAL_CHROME'),args=['--no-sandbox'])
    for status_code in [403,404,503]:
        state['demoStatusError']=status_code
        compatibility=browser.new_context(viewport={'width':430,'height':932},locale='ko-KR',timezone_id='Asia/Seoul')
        compatibility.route('**/*',lambda route: route.continue_() if route.request.url.startswith(origin+'/') or route.request.url=='about:blank' else route.abort())
        compatibility.route('**/api/**',fixture)
        page=compatibility.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(origin+'/login');page.evaluate("localStorage.setItem('accessToken','synthetic-owner');localStorage.setItem('userId','12')")
        with page.expect_response(lambda res:'/api/demo/status' in res.url):page.goto(origin+'/owner')
        page.get_by_role('heading',name='오늘의 근무',exact=True).wait_for()
        assert page.locator('.demo-panel').count()==0
        page.evaluate("localStorage.clear();localStorage.setItem('accessToken','synthetic-legacy');localStorage.setItem('userId','44')")
        with page.expect_response(lambda res:'/api/demo/status' in res.url):page.goto(origin+'/onboarding')
        if status_code==503:page.get_by_role('button',name='일반 매장 직접 등록하기',exact=True).click()
        page.get_by_role('button',name=re.compile('^사장님')).click()
        page.get_by_role('button',name='사장님으로 계속하기',exact=True).click()
        page.get_by_role('heading',name='매장을 등록해 주세요',exact=True).wait_for()
        assert page.get_by_label('매장 전화번호',exact=True).is_visible()
        assert not any(method=='POST' for method,path,actor in requests)
        compatibility.close()
    state['demoStatusError']=0
    signup_context=browser.new_context(viewport={'width':430,'height':932},locale='ko-KR',timezone_id='Asia/Seoul')
    signup_context.route('**/*',lambda route: route.continue_() if route.request.url.startswith(origin+'/') or route.request.url=='about:blank' else route.abort())
    signup_context.route('**/api/**',fixture)
    signup=signup_context.new_page();signup.on('pageerror',lambda e:errors.append(str(e)))
    signup.goto(origin+'/login');signup.evaluate("localStorage.setItem('accessToken','synthetic-new');localStorage.setItem('userId','32')")
    signup.goto(origin+'/onboarding');signup.get_by_role('button',name='요거트월드 마포점 시연 매장 만들기',exact=True).wait_for()
    assert signup.get_by_text('어떤 역할로 시작할까요?',exact=True).count()==0
    assert signup.get_by_text('가상 직원 6명',exact=False).count()==1
    signup.screenshot(path=str(OUT/'new-owner-onboarding.png'))
    signup.get_by_role('button',name='요거트월드 마포점 시연 매장 만들기',exact=True).click()
    signup.get_by_role('dialog').get_by_role('button',name='시연 매장 만들기',exact=True).click()
    signup.wait_for_url('**/owner',timeout=15000)
    assert state['bootstrapCount']==1
    assert not any(method=='POST' and path in ['owner-registrations','auth/onboarding'] for method,path,actor in requests)
    assert signup.evaluate("localStorage.getItem('accessToken')")=='synthetic-new'
    signup.goto(origin+'/owner/mypage');signup.get_by_label('사업자 등록 번호').wait_for()
    for label in ['사업자 등록 번호','매장 전화 번호']:
        assert signup.get_by_label(label).input_value()==''
        assert signup.get_by_label(label).get_attribute('placeholder')=='미등록'
    signup_context.close()
    context=browser.new_context(viewport={'width':430,'height':932},locale='ko-KR',timezone_id='Asia/Seoul')
    context.route('**/*',lambda route: route.continue_() if route.request.url.startswith(origin+'/') or route.request.url=='about:blank' else route.abort())
    context.route('**/api/**',fixture)
    owner=context.new_page();owner.on('pageerror',lambda e: errors.append(str(e)))
    owner.goto(origin+'/login');owner.evaluate("localStorage.setItem('accessToken','synthetic-owner');localStorage.setItem('refreshToken','synthetic-owner-refresh');localStorage.setItem('userId','12')")
    owner.goto(origin+'/owner');owner.get_by_role('button',name='시연 데이터 초기화',exact=True).wait_for()
    owner.set_viewport_size({'width':1440,'height':1000})
    owner.get_by_role('navigation',name='점주 메뉴',exact=True).wait_for(state='visible')
    assert owner.locator('.app-shell').get_attribute('data-owner')=='true'
    assert owner.locator('.app-shell').get_attribute('data-demo-session')=='false'
    assert owner.get_by_role('button',name='시연 데이터 초기화',exact=True).is_enabled()
    assert owner.evaluate('document.documentElement.scrollWidth <= innerWidth')
    owner.set_viewport_size({'width':430,'height':932})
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
    password=owner.get_by_label('초기화 비밀번호')
    assert password.get_attribute('type')=='password'
    assert 'Pretendard' in password.evaluate('(el) => getComputedStyle(el).fontFamily')
    password.fill('1759')
    owner.get_by_role('button',name='초기화하기',exact=True).click()
    owner.get_by_text('초기화 비밀번호가 맞지 않아요. 다시 입력해 주세요.',exact=True).wait_for()
    assert password.input_value()=='' and owner.get_by_role('button',name='초기화하기',exact=True).is_disabled()
    assert state['resetCount']==0
    password.fill(FAKE_PIN)
    owner.get_by_role('button',name='초기화하기',exact=True).click()
    dialog.wait_for(state='detached')
    owner.get_by_role('button',name='시연 데이터 초기화',exact=True).wait_for()
    assert state['resetCount']==1
    stored=owner.evaluate('Object.fromEntries(Object.entries(localStorage))')
    assert set(stored)=={'accessToken','refreshToken','userId','rssol.store.revision'}
    assert stored['accessToken']=='synthetic-owner' and stored['refreshToken']=='synthetic-owner-refresh' and stored['userId']=='12'
    # A random numeric revision may coincidentally contain a short fake PIN substring.
    # Check the exact allowed storage schema instead of comparing arbitrary digit substrings.
    assert re.fullmatch(r'[0-9]{1,10}-[0-9]{1,10}',stored['rssol.store.revision'])
    staff.goto(origin+'/employee/calendar');staff.wait_for_url('**/demo/session',timeout=12000)
    assert staff.evaluate("sessionStorage.getItem('accessToken')") is None
    assert staff.evaluate("sessionStorage.getItem('rssol.demo.tab.v1')")=='true'
    assert owner.evaluate("localStorage.getItem('accessToken')")=='synthetic-owner'
    state['resetPinConfigured']=False;owner.reload();owner.get_by_text('초기화 비밀번호의 서버 설정을 기다리고 있어요.',exact=False).wait_for()
    assert owner.get_by_role('button',name='시연 데이터 초기화',exact=True).is_disabled()
    assert owner.get_by_role('button',name='직원 화면 열기',exact=True).is_enabled()
    state['eligible']=False;owner.reload();owner.get_by_role('heading',name='오늘의 근무').wait_for()
    assert owner.locator('.demo-panel').count()==0
    native=context.new_page();native.add_init_script("window.ReactNativeWebView={postMessage(){throw new Error('native demo must not send auth')}}")
    native.goto(origin+'/demo/session#code=demo_exchange_abcdefghijklmnopqrstuvwxyz123456')
    native.get_by_text('직원 시연은 일반 브라우저에서 열어 주세요.',exact=False).wait_for()
    assert state['exchanges']==1
    assert errors==[],errors
    assert state['resetCount']==1
    output={'checks':['ordinary owner home remains usable with demo status 403,404,503','ordinary onboarding remains usable with demo status 403,404,503 without any POST','new Kakao user creates exactly one dedicated demo store without ordinary registration or typed confirmation','auth/me refetch redirects new owner to owner home with original Kakao session','null phone and business registration number show as unregistered','desktop owner navigation coexists with demo panel at 1440px','owner panel and data counts','masked password input and wrong-password rejection requiring fresh input','password input preserves upstream Pretendard font-family','password absent from browser persistent storage','360px dialog without horizontal overflow','one successful reset','separate employee tab and private sessionStorage','fragment erased','no owner Authorization on exchange','reset invalidates employee session without owner fallback','missing server password disables reset but preserves employee filming','ordinary-store panel hidden','native WebView exchange blocked'],'browserErrors':errors,'bootstrapPosts':state['bootstrapCount'],'successfulResets':state['resetCount'],'exchanges':state['exchanges'],'scope':'Synthetic HTTP fixtures only; this check does not establish live AWS deployment, Kakao signup or data reset.'}
    (OUT/'browser-check.json').write_text(json.dumps(output,ensure_ascii=False,indent=2))
    print(json.dumps(output,ensure_ascii=False))
    browser.close()
server.shutdown()
