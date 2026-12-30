import os, re, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = tempfile.mkdtemp()  # screenshots, for looking at by hand
srv = subprocess.Popen([sys.executable,'-m','http.server','8765','-d',ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
try:
  with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={'width':390,'height':750}, has_touch=True, is_mobile=True, device_scale_factor=2)
    pg = ctx.new_page(); errors=[]
    pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: m.type=='error' and errors.append(m.text))
    pg.goto('http://localhost:8765/'); pg.wait_for_selector('.cell')
    store = lambda: pg.evaluate("JSON.parse(localStorage.getItem('sudoku-v2'))")
    st = lambda: (lambda s: s['games'][s['current']])(store())
    def pick(name):
        pg.locator('#level').tap(); pg.locator('#picker').get_by_text(name, exact=True).tap(); pg.wait_for_timeout(300)
    cell = lambda c: pg.locator('.cell').nth(c)
    num = lambda d: pg.locator('#pad button').nth(d-1).tap()
    g = st(); assert g['level']=='easy'
    assert pg.evaluate("getComputedStyle(document.documentElement).touchAction") == 'pan-x pan-y'
    assert pg.evaluate("!document.dispatchEvent(new Event('gesturestart', {cancelable: true}))")
    PEERS = pg.evaluate("Sudoku.PEERS")
    a = next(c for c in range(81) if not g['puzzle'][c]); sol=g['solution'][a]
    peer = next(c for c in PEERS[a] if not g['puzzle'][c])
    # notes on a peer, then placing the digit removes it, undo restores both
    pg.locator('#notes').tap(); cell(peer).tap(); num(sol); num(sol%9+1)
    pg.locator('#notes').tap(); before=st()
    cell(a).tap(); num(sol); after=st()
    assert after['values'][a]==sol and not after['notes'][peer] & 1<<(sol-1) and after['notes'][peer]
    pg.locator('#undo').tap(); u=st(); assert u['values']==before['values'] and u['notes']==before['notes']
    # wrong value: no marking until Check
    bad = sol%9+1; cell(a).tap(); num(bad)
    assert pg.locator('.cell.wrong').count()==0
    pg.locator('#check').tap(); assert pg.locator('.cell.wrong').count()==1; assert pg.locator('#message').inner_text()=='1 wrong'
    pg.screenshot(path=SHOTS+'/play.png')
    pg.locator('#erase').tap(); assert st()['values'][a]==0 and pg.locator('.cell.wrong').count()==0
    # given is not editable
    gi = next(c for c in range(81) if g['puzzle'][c]); cell(gi).tap(); num(g['puzzle'][gi]%9+1); pg.locator('#erase').tap(); assert st()['values'][gi]==g['puzzle'][gi]
    # same-digit highlight
    d=g['puzzle'][gi]; assert pg.locator('.cell.same').count()==sum(v==d for v in st()['values'])
    # resume after reload
    snap=st(); pg.reload(); pg.wait_for_selector('.cell'); assert st()==snap
    # offline
    pg.evaluate("navigator.serviceWorker.ready.then(()=>1)"); pg.wait_for_timeout(1500)
    ctx.set_offline(True); srv.terminate(); srv.wait(); pg.reload(); pg.wait_for_selector('.cell'); assert st()==snap; ctx.set_offline(False)
    srv = subprocess.Popen([sys.executable,'-m','http.server','8765','-d',ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
    print('offline ok')
    # difficulty: cancel keeps, another level is created, going back resumes
    pg.locator('#level').tap(); pg.locator('#cancel').tap(); assert st()==snap
    pg.locator('#level').tap(); pg.screenshot(path=SHOTS+'/picker.png'); pg.locator('#cancel').tap()
    pick('Hard'); h=st(); assert h['level']=='hard' and h['puzzle']!=snap['puzzle']
    pick('Easy'); assert st()==snap
    pick('Hard'); assert st()==h
    # new game asks first, names the level, and replaces only that level
    pg.locator('#new').tap(); assert pg.locator('#confirm p').inner_text()=='Start a new Hard game?'
    pg.locator('#confirm .cancel').tap(); assert st()==h
    pg.locator('#new').tap(); pg.locator('#confirm button[value=yes]').tap(); pg.wait_for_timeout(500)
    h=st(); assert h['level']=='hard' and store()['games']['easy']==snap
    # a game saved by the first version is carried over
    both=store()
    pg.evaluate("g => { localStorage.clear(); localStorage.setItem('sudoku-v1', JSON.stringify(g)) }", snap)
    pg.reload(); pg.wait_for_selector('.cell'); assert pg.locator('#level').inner_text()=='Easy' and pg.locator('.cell.given').count()==40
    pick('Hard'); assert store()['games']['easy']==snap
    pg.evaluate("s => localStorage.setItem('sudoku-v2', JSON.stringify(s))", both); pg.reload(); pg.wait_for_selector('.cell'); assert st()==h
    # notes mode restyles the pad
    pg.locator('#notes').tap(); assert pg.locator('#pad.noting').count()==1; pg.wait_for_timeout(300); pg.screenshot(path=SHOTS+'/notes.png'); pg.locator('#notes').tap()
    # a filled row without repeats glows; one with a repeat does not
    U = pg.evaluate("Sudoku.UNITS")
    def fill_row(dup):
        row = max((u for u in U[9:18]), key=lambda u: sum(bool(h['puzzle'][c]) for c in u))
        empty = [c for c in row if not h['puzzle'][c]]
        for c in empty[:-1]: cell(c).tap(); num(h['solution'][c])
        pg.wait_for_timeout(900); last = empty[-1]; cell(last).tap()
        num(h['solution'][empty[0]] if dup else h['solution'][last])
        n = pg.locator('.cell.glow').count()
        for _ in empty: pg.locator('#undo').tap()
        pg.wait_for_timeout(900)
        return n
    assert fill_row(True)==0; assert fill_row(False)>=9
    # a digit's key shows a tick once all nine are placed, and undo brings the digit back
    d = next(d for d in range(1,10) if any(h['solution'][c]==d and not h['puzzle'][c] for c in range(81)))
    missing = [c for c in range(81) if h['solution'][c]==d and not h['puzzle'][c]]
    key = pg.locator('#pad button').nth(d-1)
    for c in missing: assert key.inner_text()==str(d); cell(c).tap(); num(d)
    assert key.inner_text()=='✓' and pg.locator('#pad button.done').count()==1
    pg.wait_for_timeout(1200); pg.screenshot(path=SHOTS+'/tick.png')
    for _ in missing: pg.locator('#undo').tap()
    assert key.inner_text()==str(d) and pg.locator('#pad button.done').count()==0 and st()['values']==h['values']
    # a tap outside either popup closes it and changes nothing, also after an earlier confirm
    for button, dialog in (('#level','#picker'), ('#new','#confirm')):
        pg.locator(button).tap(); pg.wait_for_timeout(400)
        pg.touchscreen.tap(195, 80); pg.wait_for_timeout(300)
        assert not pg.locator(dialog).evaluate('d => d.open') and st()['values']==h['values'] and st()['puzzle']==h['puzzle']
    pg.locator('#new').tap(); pg.wait_for_timeout(400); pg.locator('#confirm p').tap(); assert pg.locator('#confirm').evaluate('d => d.open')
    # focusing a button must not scroll the dialog while the sheet is still sliding in
    for button, dialog in (('level','picker'), ('new','confirm')):
        assert pg.evaluate("([b,d]) => { document.getElementById(b).click(); return document.getElementById(d).scrollTop }", [button, dialog]) == 0
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    pg.locator('#new').tap(); pg.wait_for_timeout(400)
    # the sheet is still there while it slides away, then the dialog closes
    pg.locator('#confirm .cancel').tap()
    assert pg.locator('#confirm').evaluate("d => d.open && d.classList.contains('closing')")
    pg.wait_for_timeout(400); assert not pg.locator('#confirm').evaluate('d => d.open || d.classList.contains("closing")')
    pg.locator('#level').click(); pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    assert not pg.locator('#picker').evaluate('d => d.open') and st()['values']==h['values']
    pg.wait_for_timeout(900)
    # solve completely
    for c in range(81):
        if not h['puzzle'][c]: cell(c).tap(); num(h['solution'][c])
    assert pg.locator('.cell.glow').count()==81; pg.screenshot(path=SHOTS+'/done.png')
    pg.wait_for_selector('#win', state='visible'); assert pg.locator('#win h1').inner_text()=='purrfect!' and pg.locator('#solvedlevel').inner_text()=='Hard solved'
    pg.wait_for_timeout(1000); pg.screenshot(path=SHOTS+'/win.png'); done=st()
    pg.wait_for_timeout(1200)  # the confetti is gone, not left lying over the screen
    assert pg.evaluate("[...document.querySelectorAll('#confetti i')].every(i => getComputedStyle(i).opacity === '0')")
    pg.reload(); pg.wait_for_selector('#win', state='visible'); assert st()==done
    pg.locator('#again').tap(); pg.locator('#cancel').tap(); assert pg.locator('#win').is_visible()
    # one piece per solved puzzle, and solving is not counted twice after a reload
    assert pg.evaluate("localStorage.getItem('sudoki-cats')")=='1' and pg.locator('#prize .collage b').count()==1
    # the album shows what has been collected
    pg.locator('#again').tap(); pg.locator('#catscard').tap(); pg.wait_for_timeout(700)
    assert pg.locator('#album').evaluate('d => d.open') and pg.locator('#cats .collage b').count()==1; pg.screenshot(path=SHOTS+'/album.png')
    pg.locator('#album .cancel').tap(); pg.wait_for_timeout(400); assert not pg.locator('#album').evaluate('d => d.open')
    print('SHOTS', SHOTS)
    # every cat picture must be in the offline cache
    read = lambda f: open(os.path.join(ROOT, f)).read()
    pictures = re.findall(r"src: '([^']+)'", read('app.js'))
    assert pictures and all(f"'{f}'" in read('sw.js') for f in pictures), pictures
    # broken stored numbers do not break the screens
    for bad in ('999', '-5', 'abc', '2.7'):
        pg.evaluate("v => localStorage.setItem('sudoki-cats', v)", bad); pg.reload(); pg.wait_for_selector('#win', state='visible')
        pg.locator('#again').tap(); pg.wait_for_timeout(400); pg.locator('#catscard').tap(); pg.wait_for_timeout(700)
        assert pg.locator('#album').evaluate('d => d.open'); pg.locator('#album .cancel').tap(); pg.wait_for_timeout(400)
    # the finished screen with a full picture fits on a small phone
    pg.evaluate("() => { const s = JSON.parse(localStorage.getItem('sudoku-v2')); s.games[s.current].piece = 9; localStorage.setItem('sudoku-v2', JSON.stringify(s)) }")
    pg.set_viewport_size({'width':320,'height':568}); pg.reload(); pg.wait_for_selector('#win', state='visible'); pg.wait_for_timeout(1200)
    fit = pg.evaluate("() => { const r = s => document.querySelector(s).getBoundingClientRect(); return [r('#solvedlevel').bottom, r('#prize .collage').top, r('#prize figure').bottom, r('#again').top, r('#again').bottom, r('#prize .collage').width] }")
    assert fit[0] <= fit[1] and fit[2] <= fit[3] and fit[4] <= 568 and fit[5] > 150, fit
    pg.set_viewport_size({'width':390,'height':750})
    # layout: nothing off screen on small and large phones
    for w,hh in ((320,568),(375,667),(393,659),(393,759),(430,850),(1280,800)):
        pg.set_viewport_size({'width':w,'height':hh}); pg.wait_for_timeout(1000)
        pg.screenshot(path=f'{SHOTS}/w{w}x{hh}.png')
        pg.locator('#again').tap(); pg.locator('#picker').get_by_text('Easy', exact=True).tap(); pg.wait_for_selector('#win', state='hidden'); pg.wait_for_timeout(300)
        pg.screenshot(path=f'{SHOTS}/s{w}x{hh}.png')
        r=pg.evaluate('''()=>{const q=s=>document.querySelector(s).getBoundingClientRect();return {sw:document.documentElement.scrollWidth,sh:document.documentElement.scrollHeight,cell:q('.cell').width,key:q('#pad button').height,pill:q('#new').height,
          gap_board_tools:q('#tools').top-q('#frame').bottom,head_vs_new:q('#new').left-q('#kiki').right,head_vs_level:q('#kiki').left-q('#level').right,bottom:q('#pad').bottom,rows:new Set([...document.querySelectorAll('#pad button')].map(b=>Math.round(b.getBoundingClientRect().top))).size}}''')
        print((w,hh),{k:round(v,1) for k,v in r.items()})
        assert r['sw']<=w and r['sh']<=hh and r['gap_board_tools']>=0 and r['head_vs_new']>=0 and r['head_vs_level']>=0 and r['bottom']<=hh and r['pill']>=44 and r['rows']==2
        # solve again so the next size starts from the finished view
        e=st()
        for c in range(81):
            if not e['puzzle'][c]: cell(c).tap(); num(e['solution'][c])
        pg.wait_for_selector('#win', state='visible')
    assert not errors, errors
    print('UI OK')
finally:
  srv.terminate()
