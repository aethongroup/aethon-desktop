import os, time
FIREFOX = os.environ.get('FIREFOX_BIN', 'firefox')
GECKO = os.environ.get('GECKODRIVER_BIN', 'geckodriver')
OUT = os.environ.get('E2E_OUT', '.')
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
def driver(w=412, h=860):
    o = Options(); o.add_argument('-headless'); o.add_argument(f'--width={w}'); o.add_argument(f'--height={h}')
    o.binary_location = FIREFOX
    d = webdriver.Firefox(options=o, service=Service(GECKO))
    d.set_window_size(w, h); return d
