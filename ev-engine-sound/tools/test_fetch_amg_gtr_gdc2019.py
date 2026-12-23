import hashlib
import io
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fetch_amg_gtr_gdc2019 import acquire, download


class AcquisitionTest(unittest.TestCase):
    def test_no_acceptance_no_network(self):
        with tempfile.TemporaryDirectory() as d, patch('fetch_amg_gtr_gdc2019.urlopen') as connection:
            with self.assertRaisesRegex(ValueError, 'accept'):
                acquire(Path(d) / 'output', False)
            connection.assert_not_called()

    def test_expected_size_and_sha(self):
        data = b'test bytes'
        digest = hashlib.sha256(data).hexdigest()
        with tempfile.TemporaryDirectory() as d, patch('fetch_amg_gtr_gdc2019.urlopen', return_value=io.BytesIO(data)):
            path = Path(d) / 'test.wav'
            download('https://example.com/test.wav', path, digest, len(data))
            self.assertEqual(path.read_bytes(), data)
        with tempfile.TemporaryDirectory() as d, patch('fetch_amg_gtr_gdc2019.urlopen', return_value=io.BytesIO(data)):
            with self.assertRaisesRegex(ValueError, 'did not match'):
                download('https://example.com/test.wav', Path(d) / 'test.wav', '0' * 64, len(data))

if __name__ == '__main__':
    unittest.main()
