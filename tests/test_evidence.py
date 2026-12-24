"""Independent checks on the scope and units of the published data."""
from pathlib import Path
import json,unittest
class Data(unittest.TestCase):
    def test_published_values(self):
        text=(Path(__file__).resolve().parents[1]/'web/data.js').read_text()
        data=json.loads(text.split('=',1)[1].strip().removesuffix(';'))
        self.assertTrue(data)
        for r in data['orders']:
            assert sum(r[k]for k in ('L1','L2','L4','L9','T2','Other'))==r['total']
        pairs={(r['quarter_start'],r['form']) for r in data['hearing']}
        assert len(pairs)==len(data['hearing'])
        assert all(r['mean_days']>=0 for r in data['hearing'])
