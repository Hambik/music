"""Synthetic fixtures only; no real vehicle claims or restricted audio."""
import json
import tempfile
import unittest
from pathlib import Path

import numpy as np
from scipy.io.wavfile import write

from amg_normalize import normalize, validate_manifest


class NormalizationTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.manifest = self.root / 'manifest.json'
        self.output = self.root / 'normalized'

    def tearDown(self):
        self.temp.cleanup()

    def entry(self, id_, scale, group='shared', rate=96_000, stereo=True, **extra):
        t = np.arange(rate // 3) / rate
        audio = scale * np.sin(2 * np.pi * 200 * t)
        if stereo:
            audio = np.column_stack([audio, audio * 0.5])
        path = self.root / f'{id_}.wav'
        write(path, rate, np.float32(audio))
        return {
            'id': id_, 'path': path.name, 'group': group,
            'vehicle': 'unknown', 'source_kind': 'synthetic', 'source': 'generated test fixture',
            'rights': 'local fixture', 'local_normalization_allowed': True,
            'perspective': 'test', 'load': 'unknown', 'rpm_min': None, 'rpm_max': None,
            **extra,
        }

    def save(self, entries):
        self.manifest.write_text(json.dumps({'schema': 1, 'assets': entries}))

    def test_group_levels_and_channel_balance(self):
        self.save([self.entry('loud', 0.8), self.entry('quiet', 0.4)])
        report = normalize(self.manifest, self.output)
        loud, quiet = report['assets']
        self.assertAlmostEqual(loud['gain_db'], quiet['gain_db'])
        self.assertAlmostEqual(loud['output_metrics']['rms_dbfs'] - quiet['output_metrics']['rms_dbfs'], 6.0206, places=2)
        self.assertAlmostEqual(loud['output_metrics']['estimated_true_peak_dbfs'], -6.0, places=2)
        self.assertEqual(loud['frames'], 16_000)
        self.assertEqual(report['format'], {'sample_rate_hz': 48_000, 'pcm_bits': 24})
        self.assertTrue((self.output / 'normalization_report.json').is_file())
        self.assertTrue(any('synthetic' in w for w in loud['warnings']))

    def test_quiet_source_boost_capped(self):
        self.save([self.entry('quiet', 0.001, stereo=False)])
        report = normalize(self.manifest, self.output)
        row = report['assets'][0]
        self.assertAlmostEqual(row['gain_db'], 12.0, places=4)
        self.assertLess(row['output_metrics']['sample_peak_dbfs'], -45)

    def test_rights_missing_rejected(self):
        self.save([self.entry('no-rights', 0.1, local_normalization_allowed=False)])
        with self.assertRaisesRegex(ValueError, 'normalization_allowed'):
            normalize(self.manifest, self.output)
        self.assertFalse(self.output.exists())

    def test_originals_and_prior_outputs_protected(self):
        a = self.entry('orig', 0.2)
        before = (self.root / a['path']).read_bytes()
        self.save([a])
        normalize(self.manifest, self.output)
        with self.assertRaisesRegex(ValueError, 'new directory'):
            normalize(self.manifest, self.output)
        self.assertEqual(before, (self.root / a['path']).read_bytes())

    def test_silence_is_not_infinite_gain(self):
        self.save([self.entry('silent', 0)])
        row = normalize(self.manifest, self.output)['assets'][0]
        self.assertEqual(row['gain_db'], 0)
        self.assertEqual(row['output_metrics']['sample_peak'], 0)
        self.assertIsNone(row['output_metrics']['sample_peak_dbfs'])
        self.assertIn('silence; not valid engine source', row['warnings'])

    def test_invalid_rpm_and_ids(self):
        a = self.entry('orig', 0.2)
        self.save([{**a, 'rpm_min': 3000, 'rpm_max': 2000}])
        with self.assertRaisesRegex(ValueError, 'RPM bounds'):
            validate_manifest(self.manifest)
        self.save([{**a, 'id': '../escape'}])
        with self.assertRaisesRegex(ValueError, 'invalid id'):
            validate_manifest(self.manifest)


if __name__ == '__main__':
    unittest.main()
