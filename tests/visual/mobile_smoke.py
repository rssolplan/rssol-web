"""Render production clients with synthetic GET responses. No production services are contacted."""
from pathlib import Path
from datetime import datetime
import json, re, threading, functools, os, tempfile
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright
W = Path(__file__).resolve().parents[2]
DIST = Path(os.environ.get("RSSOL_VISUAL_DIST", W / "dist"))
OUT = Path(os.environ["RSSOL_VISUAL_OUTPUT"]) if "RSSOL_VISUAL_OUTPUT" in os.environ else Path(tempfile.mkdtemp(prefix="rssol-fe01-"))
OUT.mkdir(parents=True, exist_ok=True)
BASE = os.environ.get("RSSOL_VISUAL_BASELINE")
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if not (Path(self.directory)/self.path.split('?',1)[0].strip('/')).is_file(): self.path='/index.html'
        try:
            return super().do_GET()
        except (BrokenPipeError, ConnectionResetError):
            return
    def log_message(self,*args): pass
def serve(directory):
    srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(directory)))
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    return srv,'http://127.0.0.1:'+str(srv.server_port)
def run():
    tests=[];problems=[]; flags={'enroll':False,'staff':False,'long':False,'failure':False,'manager':False};posted=[]
    def fixture(route):
        u=urlsplit(route.request.url); p=u.path.removeprefix('/api/');query=parse_qs(u.query)
        name='모퉁이 카페' if not flags['long'] else '이름이 아주 긴 매장 중앙로 본점 주말 운영팀'
        store={'storeId':7,'name':name,'storeCode':'SAMPLE','address':'예시로 12','phoneNumber':'','position':'STAFF' if flags['staff'] else 'OWNER'}
        shift={'id':41,'workShiftId':41,'userId':12,'userStoreId':13,'username':'김하늘','startDatetime':'2026-12-11T09:00:00','endDatetime':'2026-12-11T14:00:00','storeName':name,'workDate':'2026-12-11','storeId':7}
        person = {'username':'김하늘', 'status':'HIRED','position':'STAFF','role':'STAFF','userStoreId':13,'storeName':name,'email':'staff@example.invalid','hireDate':'2026-12-01','daysWorked':11,'accountNumber':'','profileImageUrl':None,'lateCount':0,'absenceCount':0}
        plan = {'id':9, 'storeId':7, 'startDate':'2026-12-14','endDate':'2026-12-20','status':'REQUESTED','roster':[{'memberId':13,'name':'김하늘'}], 'seats':[], 'submissions':[], 'myMemberId':13,'myAvailability':{'submitted':False,'blocks':[]},'candidate':None, 'revision':1}
        seat = {'seatId': 1, 'startDatetime': '2026-12-14T09:00:00', 'endDatetime': '2026-12-14T14:00:00'}
        generated = dict(plan, id=11, status='GENERATED', seats=[seat], candidate={
            'hardValid': True, 'shortageCount': 0, 'issues': [],
            'assignments': [{'seatId': 1, 'memberId': 13, 'fixed': False}],
            'metrics': [{'memberId': 13, 'totalMinutes': 300, 'nightMinutes': 0}],
        })
        closed = dict(plan, id=10, status='CONFIRMED', myConfirmedShifts=[
            dict(shift, workDate='2026-12-14', startDatetime=seat['startDatetime'],
                 endDatetime=seat['endDatetime'], shiftStatus='SCHEDULED'),
        ])
        change = dict(shift, id=15,storeId=7,planId=9,kind='SWAP',state='OPEN',revision=1,requesterName='박봄',reason='오후 근무 대타를 구합니다.',myResponse=None,history=[],
                      actions={'canReview':not flags['staff'],'canRespond':flags['staff']},responses=[{'memberId':13,'name':'김하늘','status':'ACCEPTED','canApprove':True,'canReject':True}] if not flags['staff'] else [])
        status=200; body=[]
        if route.request.method!='GET':
            posted.append((p,route.request.method));status=503;body={'message':'검증용 요청 결과 확인 필요'}
        elif flags['failure'] and p=='schedules/store/week':status=503;body={'message':'기간 조회 일시 실패'}
        elif p=='schedule-plans':body=[plan,generated,closed]
        elif p.endswith('/availability-draft'):body={'sourcePlanId':None,'blocks':[],'exceedsBlockLimit':False}
        elif p=='schedule-plans/9':body=plan
        elif p=='schedule-plans/11':body=generated
        elif p=='schedule-plans/10':body=closed
        elif p=='shift-changes/context':body={'storeId':7,'position':store['position'],'shifts':[dict(shift,name='김하늘',canRequestSwap=True,canRequestExtra=True)]}
        elif p=='shift-changes':body=[change]
        elif p=='shift-changes/15':body=change
        elif p=='notifications/unread-count':body={'count':1,'storeId':7}
        elif p=='notifications':body=[{'id':5,'storeId':7,'message':'새 근무 변경 요청','createdAt':'2026-12-11T09:00:00','isRead':False,'targetType':'SHIFT_CHANGE','targetId':15}]
        elif p=='store/staff/summary':body={'staffList':[person]}
        elif p.startswith('administration-staff/') and p.endswith('/profile'):body=person
        elif p.startswith('administration-staff/') and p.endswith('/attendance'):body={'attendances':[],'totalAttendance':0,'totalLateCount':0,'totalAbsentCount':0}
        elif p=='payroll/rules':body={'storeId':7,'year':int(query['year'][0]),'month':int(query['month'][0]),'revision':0,'paymentDay':None,'settings':{'fiveOrMoreEmployees':None,'holidayDates':[],'breaks':[],'contracts':[],'deduction':{'method':'UNCONFIGURED'}}}
        elif p=='stores/7/location':body={'storeId':7,'configured':False,'address':store['address']}
        elif p=='attendance/corrections/context':body={'storeId':7,'workDate':'2026-12-11','hasSchedule':True,'current':{'checkInTime':None,'checkOutTime':None},'revision':1}
        elif p.startswith('payroll/work-records/'):body={'storeId':7,'year':int(query['year'][0]),'month':int(query['month'][0]),'zoneId':'Asia/Seoul','people':[],'issues':[],'summary':{'plannedSeconds':0,'observedSeconds':0,'shiftCount':0,'notRecordedCount':0,'openCount':0,'completeCount':0,'unlinkedCount':0,'canceledCount':0}}
        elif p=='auth/me':body={'userId':12,'activeStoreId':None if flags['enroll'] else 7,'position':store['position'],'employmentStatus':'HIRED'}
        elif p=='mypage/active-store' or p=='mypage/owner/store':body=store
        elif p.endswith('stores'):body=[store]
        elif p=='banks':body=[{'id':1,'name':'시험 은행'}]
        elif p.endswith('profile'):
            body = {'userId':12, 'username':'김하늘' if flags['staff'] else '이사장',
                    'email':'demo@example.invalid', 'profileImageUrl':None,
                    'position':store['position'], 'employmentStatus':'HIRED'}
            if flags['staff']:
                body.update(phoneNumber='', currentStore=store, bankAccount=None)
            else:
                body['businessRegistrationNumber']=''
            if flags['manager']:  # FE-01 design preview only; scoped API role remains OWNER.
                body.update(displayRole='MANAGER', username='박매니저')
        elif p.startswith('schedules/'):body=[shift] if query.get('start',[''])[0]<='2026-12-11'<=query.get('end',['9999'])[0] else []
        elif p=='todos':body={'storeId':7,'date':query['date'][0],'userId':12,'position':store['position'],'storeTodos':[{'id':1,'authorId':12,'content':'오픈 준비와 재고 확인','completed':False}],'handoverTodos':[],'personalTodos':[]}
        elif p=='store-settings':body={'openTime':'09:00','closeTime':'20:00','useSegments':False}
        elif p=='attendance/today':body={'storeId':7,'attendanceId':None,'workDate':'2026-12-11','status':'SCHEDULED','isCheckedIn':False,'isCheckedOut':False,'checkInTime':None,'checkOutTime':None}
        elif p.startswith('attendance/requests/'):status=404;body={}
        elif p.startswith('payroll/'): body={'staffList':[],'workers':[],'items':[],'stores':[]}
        elif 'summary' in p:body={'staffList':[]}
        route.fulfill(status=status,json=body)
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('RSSOL_VISUAL_CHROME'),args=['--no-sandbox','--disable-dev-shm-usage'])
        for kind,dist in ([('before',Path(BASE))] if BASE else []) + [('after',DIST)]:
            srv,origin=serve(dist);ctx=browser.new_context(viewport={'width':430,'height':932},locale='ko-KR',timezone_id='Asia/Seoul')
            pg=ctx.new_page();pg.set_default_timeout(4200); pg.clock.set_fixed_time(datetime.fromisoformat('2026-12-11T09:30:00+09:00'))
            ctx.route('**/*', lambda route: route.continue_() if route.request.url.startswith(origin + '/') else route.abort())
            ctx.route('**/api/**',fixture)
            pg.on('pageerror',lambda e:problems.append(str(e)[:165]))
            def visit(route,role='owner',enroll=False):
                flags.update(staff=role=='employee',enroll=enroll)
                pg.goto(origin+'/login'); pg.evaluate("localStorage.clear()")
                if route not in ('/login','/'):pg.evaluate("localStorage.setItem('accessToken','visual-fixture');localStorage.setItem('userId','12')")
                pg.goto(origin+route); pg.wait_for_timeout(1250);pg.evaluate('document.fonts.ready')
            def shot(key):
                assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), key
                pg.screenshot(path=str(OUT/(kind+'-'+key+'.png')))
            for route,key,role in [('/login','3-2','owner'),('/owner','3-236','owner'),('/owner/calendar','3-401','owner'),('/owner/mypage','5-441','owner'),('/employee','5-555','employee'),('/owner/schedule/add','126-7','owner'),('/onboarding','3-104','owner')]:
                visit(route,role,route=='/onboarding');shot(key)
            if kind=='after':
                # Existing workflows serve additional design variants under the same route.
                for route, frame, role in [
                    ('/owner/todo','3-561','owner'),('/owner/schedule/list','3-629','owner'),
                    ('/owner/schedule/candidate?plan=11','3-743','owner'),('/owner/shift-changes','3-855','owner'),
                    ('/owner/manage/employee','3-892','owner'),('/owner/manage/employee/13','3-1003','owner'),
                    ('/owner/manage/wage','5-2','owner'),('/owner/attendance-corrections','5-255','owner'),
                    ('/owner/notification/home','5-308','owner'),('/owner/mypage/managestore','5-349','owner'),
                    ('/owner/store-settings','5-374','owner'),('/owner/shift-changes?change=15','8-1054','owner'),
                    ('/employee/calendar','5-720','employee'),('/employee/todo','5-841','employee'),
                    ('/employee/schedule/modifying?plan=9','5-905','employee'),('/employee/schedule/modifying?plan=10','5-975','employee'),
                    ('/employee/shift-changes','5-1067','employee'),('/employee/manage','5-1101','employee'),
                    ('/employee/attendance-corrections','5-1243','employee'),('/employee/notification','5-1293','employee'),
                    ('/employee/mypage/managestore','5-1334','employee'),('/employee/shift-changes?change=15','8-2584','employee'),
                    ('/employee/mypage','8-2989','employee'),
                ]:
                    visit(route,role)
                    if frame == '3-743':
                        pg.get_by_text('모든 필요 인원에 배정했습니다.', exact=True).scroll_into_view_if_needed()
                    elif frame in ('5-905', '5-975'):
                        state = '내 가능시간 제출' if frame == '5-905' else '확정된 내 근무'
                        pg.get_by_role('region', name=state, exact=True).scroll_into_view_if_needed()
                    if frame in ['8-1054','8-2584']:
                        panel=pg.locator('.decision-actions').first
                        panel.scroll_into_view_if_needed()
                        buttons=panel.get_by_role('button').all()
                        assert len(buttons)==2 and abs(buttons[0].bounding_box()['y']-buttons[1].bounding_box()['y'])<2
                    shot(frame)
                visit('/owner/schedule/list')
                pg.get_by_role('button',name='새 가능시간 요청',exact=True).click()
                pg.get_by_role('heading',name='새 가능시간 요청',exact=True).scroll_into_view_if_needed()
                shot('3-666')
                for role, frame in [('owner','12-648'),('employee','12-2369')]:
                    visit('/'+role,role)
                    pg.get_by_role('button',name='매장 메뉴').click()
                    pg.get_by_text('등록 매장 1곳',exact=True).wait_for()
                    pg.wait_for_timeout(320);shot(frame)
                    menu=pg.get_by_role('dialog',name='매장 전환 메뉴')
                    assert menu.evaluate('(el) => el.contains(document.activeElement)')
                    logout=menu.get_by_role('button',name='로그아웃',exact=True)
                    close=menu.get_by_role('button',name='닫기',exact=True)
                    logout.focus()
                    pg.keyboard.press('Tab')
                    assert close.evaluate('(el) => el === document.activeElement')
                    pg.keyboard.press('Shift+Tab')
                    assert logout.evaluate('(el) => el === document.activeElement')
                    pg.keyboard.press('Escape')
                    menu.wait_for(state='detached')
                    trigger=pg.get_by_role('button',name='매장 메뉴')
                    assert trigger.evaluate('(el) => el === document.activeElement')
                    trigger.press('Enter')
                    pg.get_by_role('button',name='닫기',exact=True).press('Space')
                    assert trigger.evaluate('(el) => el === document.activeElement')
                tests.append('점주·직원 매장 메뉴의 모달 초점 유지와 Esc·닫기 후 복귀')
                flags['manager']=True
                for route,frame in [('/owner','87-122'),('/owner/mypage','87-216')]:
                    visit(route);shot(frame)
                flags['manager']=False
                for role,label,frame in [('owner','사장님','3-125'),('employee','알바생','3-204')]:
                    visit('/onboarding',role,True)
                    pg.get_by_role('button',name=re.compile('^'+label)).first.click()
                    if role=='owner':shot('11-66')
                    pg.get_by_role('button',name=label+'으로 계속하기').click()
                    pg.get_by_role('heading',level=1).wait_for();shot(frame)
                    if role=='owner':
                        pg.get_by_label('매장 이름',exact=True).fill('모퉁이 카페')
                        pg.get_by_label('매장 주소',exact=True).fill('검증용 예시로 12')
                        pg.locator('input[name=storePhone]').fill('00000000')
                        pg.locator('input[name=businessNumber]').fill('0000000000')
                        pg.get_by_label('입사 날짜',exact=True).fill('2026-12-01')
                        pg.get_by_role('button',name='다음',exact=True).click()
                        pg.get_by_role('heading',name='운영 시간을 설정해 주세요').wait_for()
                        shot('8-214')
                        split=pg.get_by_role('button',name='파트 타임 나누기',exact=True)
                        split.press('Space')
                        assert split.get_attribute('aria-pressed') == 'false'
                        split.press('Enter')
                        assert split.get_attribute('aria-pressed') == 'true'
                        add=pg.get_by_role('button',name='추가하기',exact=True)
                        count=pg.get_by_role('button',name=re.compile(r'^구간 \d+ 삭제$')).count()
                        add.press('Enter')
                        pg.get_by_role('button',name=f'구간 {count+1} 삭제',exact=True).press('Space')
                        assert add.evaluate('(el) => el === document.activeElement')
                        assert pg.get_by_role('combobox',name='구간 1 시작 시간',exact=True).count() == 1
                    else:
                        account=pg.get_by_label('계좌번호',exact=True)
                        account.fill('abc')
                        assert account.get_attribute('aria-invalid') == 'true'
                        assert pg.get_by_role('alert').filter(has_text='숫자만').is_visible()
                        assert account.get_attribute('aria-describedby') == 'account-error'
                        account.fill('123')
                        assert account.get_attribute('aria-invalid') == 'false'
                        assert pg.get_by_label('매장 등록번호',exact=True).is_visible()
                        assert pg.get_by_label('입사 날짜',exact=True).is_visible()
                tests.extend(['온보딩 구간의 키보드 추가·삭제와 초점 복귀','직원 가입 필드 이름과 계좌번호 오류 연결'])
                visit('/owner/store-settings')
                edit=pg.get_by_role('button',name=re.compile('매장 이름 수정'))
                edit.press('Enter')
                name=pg.get_by_role('textbox',name='매장 이름',exact=True)
                assert name.evaluate('(el) => el === document.activeElement')
                name.press('Enter')
                pg.wait_for_function("document.activeElement?.getAttribute('aria-label')?.includes('매장 이름 수정')")
                pg.get_by_role('button',name='스케줄',exact=True).press('Enter')
                start=pg.get_by_role('combobox',name='매장 운영 시작 시간',exact=True)
                start.focus()
                pg.keyboard.press('Tab')
                end=pg.get_by_role('combobox',name='매장 운영 종료 시간',exact=True)
                assert end.evaluate('(el) => el === document.activeElement && getComputedStyle(el).outlineStyle !== "none"')
                split=pg.get_by_role('button',name='파트 타임 나누기',exact=True)
                if split.get_attribute('aria-pressed') != 'true':
                    split.press('Space')
                add=pg.get_by_role('button',name='추가하기',exact=True)
                add.press('Enter')
                add.press('Enter')
                remove=pg.get_by_role('button',name=re.compile(r'^구간 \d+ 삭제$')).last
                remove.press('Space')
                assert add.evaluate('(el) => el === document.activeElement')
                for control in [start,end,split,add]:
                    bounds=control.bounding_box()
                    assert bounds['width'] >= 24 and bounds['height'] >= 24
                tests.append('매장명·시간 설정 키보드 조작, 초점 표시·복귀와 터치 영역')
                visit('/login');pg.reload(wait_until='domcontentloaded')
                pg.locator('.splash-page').wait_for();shot('8-298')
                for role,node in [('owner','12-382'),('employee','12-2718')]:
                    visit('/'+role+'/calendar',role);pg.get_by_role('button',name='주간',exact=True).click();shot(node)
                tests.extend(['점주 최종 승인·직원 응답 버튼 배치','역할별 매장 메뉴','온보딩 역할·정보·운영 단계','매니저 역할 표시 전용'])
                visit('/owner/calendar')
                pg.get_by_role('button',name='월간',exact=True).click();shot('108-4')
                pg.get_by_role('button',name='2026년 12월',exact=True).click()
                pg.get_by_role('dialog',name='월 선택').wait_for();shot('108-323')
                pg.get_by_role('button',name='다음',exact=True).click()
                pg.get_by_role('button',name='1월',exact=True).click()
                assert pg.get_by_role('button',name='2027년 1월',exact=True).is_visible()
                pg.get_by_role('button',name='2027-01-31',exact=True).click()
                pg.get_by_role('button',name='주간',exact=True).click()
                pg.get_by_role('button',name=re.compile('1월 31일.*2월 6일')).click()
                dialog=pg.get_by_role('dialog',name='날짜 선택')
                dialog.wait_for()
                shot('108-324')
                dialog.get_by_role('button').last.focus()
                pg.keyboard.press('Tab')
                # Native modal dialogs can move focus to browser chrome between cycles.
                pg.keyboard.press('Tab')
                assert dialog.evaluate('(el) => el.contains(document.activeElement)')
                pg.get_by_role('button',name='표시 기간 · 월 선택').click()
                pg.get_by_role('button',name='2월',exact=True).click();pg.get_by_role('button',name='2027-02-12',exact=True).click()
                pg.get_by_role('button',name='일간',exact=True).click()
                assert pg.get_by_role('button',name='2월 12일 금요일').is_visible()
                pg.get_by_role('button',name='2월 12일 금요일').click();pg.get_by_role('dialog').wait_for();pg.keyboard.press('Escape')
                pg.locator('dialog').wait_for(state='detached')
                trigger=pg.get_by_role('button',name='2월 12일 금요일')
                trigger.click();pg.get_by_role('dialog').wait_for();pg.go_back();pg.locator('dialog').wait_for(state='detached')
                assert trigger.evaluate('(b) => document.activeElement === b')
                tests.append('브라우저 뒤로가기와 날짜 버튼 포커스 복귀')
                tests.extend(['연말 월 이동','날짜 선택 → 월 선택 → 날짜 확정','일·주·월 보기 전환 시 날짜 유지','Esc 닫기'])
                pg.get_by_role('link',name='시간표 생성').click()
                plus=pg.get_by_role('button',name='시간대 추가')
                for i in range(7):plus.click()
                assert plus.is_disabled(); assert pg.locator('input[type=time]').count()==16
                for width in [360,390,430]:
                    pg.set_viewport_size({'width':width,'height':800 if width<430 else 932})
                    pg.get_by_role('button',name='마지막 시간대 삭제').scroll_into_view_if_needed()
                    assert pg.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    assert pg.locator('.slot-row').evaluate_all('(rows)=>rows.every(r=>r.scrollWidth<=r.clientWidth+1)')
                    submit=pg.get_by_role('button',name='스케줄 입력 요청',exact=True);assert submit.bounding_box()['y']+submit.bounding_box()['height']<=pg.viewport_size['height']+1
                    shot('slots8-'+str(width))
                for i in range(7):pg.get_by_role('button',name='마지막 시간대 삭제').click()
                assert pg.locator('input[type=time]').count()==2
                assert not pg.get_by_role('button',name='마지막 시간대 삭제').count()
                pg.get_by_label('요청 시작일').fill('2026-12-14');pg.get_by_label('요청 종료일').fill('2026-12-18');pg.get_by_label('시간대 1 필요 인원').fill('2')
                pg.get_by_role('button',name='뒤로 가기').click();pg.get_by_role('link',name='시간표 생성').click()
                assert pg.get_by_label('요청 시작일').input_value()=='' and pg.locator('input[type=time]').count()==2
                tests.extend(['세 보기에서 공통 생성 경로','시간대 1→8→1 및 경계','360·390·430px 8행·하단 생성 버튼','재진입 입력 초기화'])
                for mode in ["일간","주간","월간"]:
                    visit('/owner/calendar');pg.get_by_role('button',name=mode,exact=True).click()
                    pg.get_by_role('link',name='시간표 생성').click();pg.get_by_label('요청 시작일').wait_for()
                    assert pg.url.endswith('/owner/schedule/add')
                    bounds=pg.get_by_role('button',name='스케줄 입력 요청',exact=True).bounding_box()
                    assert bounds['y']+bounds['height']>=pg.viewport_size['height']-50
                visit('/employee/calendar','employee');assert not pg.get_by_role('button',name='월간',exact=True).count()
                tests.append('직원 화면 일간·주간만 노출')
                flags['long']=True;visit('/owner')
                for width in [360,390,430]:
                    pg.set_viewport_size({'width':width,'height':800});assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth');assert pg.get_by_role('navigation',name='주요 메뉴').is_visible()
                tests.append('긴 매장명과 하단 탐색')
                flags['long']=False;flags['failure']=True;visit('/owner/calendar');pg.get_by_role('button',name='월간',exact=True).click();pg.get_by_role('alert').wait_for();flags['failure']=False;pg.get_by_role('button',name='다시 확인',exact=True).click();pg.get_by_text('김하늘',exact=True).first.wait_for();tests.append('월간 조회 실패와 수동 재조회')
            ctx.close();srv.shutdown()
        browser.close()
    print(json.dumps({'captureDirectory':str(OUT),'checks':tests,'requestedWrites':posted,'pageErrors':problems},ensure_ascii=False))
    assert not problems and not posted
if __name__=='__main__':run()
