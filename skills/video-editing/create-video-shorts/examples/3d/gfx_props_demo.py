# the prop demo pages: copy props_demo.js to gfx/assets/ and this file to scripts/, then from W:
#   $PY scripts/gfx_props_demo.py ; node scripts/still3d.cjs demo_fx 0.5,1.6,3
import json, os, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)) + '/..'); sys.path.insert(0, 'scripts')
if not os.path.exists('cut.json'): os.environ.setdefault('GFX_CUT', json.load(open('project.json', encoding='utf-8'))['skill_dir'] + '/examples/3d/demo_cut.json')   # works before anything is cut
from build_gfx_common import page, k3d_html
for kind in ('desk', 'living', 'fx'):
    page('demo_' + kind, dict(id='demo_' + kind, dur=4.0, mode='fv', cards=[], moves=[], reveals=[], sfx=[], thumb=[]), extra_html=k3d_html('assets/props_demo.js', dict(kind=kind, mode='fv', dur=4.0)))
    print('gfx/demo_' + kind + '.html')
