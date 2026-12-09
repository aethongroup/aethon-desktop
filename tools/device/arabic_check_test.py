#!/usr/bin/env python3
"""The cases the English-painted filter has to get right.

Run: python3 tools/device/arabic_check_test.py

The gate fails a build when any visible line is still English while the page is in Arabic, so a filter
that mistakes a track label for untranslated copy fails a correct build. V1 and T1 are track labels, AA+
is a text size control, and OK / No / On are real copy that must still count.
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import arabic_check as ac


class EnglishPaintedFilter(unittest.TestCase):
    def test_track_label_with_a_digit_is_not_english(self):
        self.assertFalse(ac.has_english_word('V1'))
        self.assertFalse(ac.has_english_word('T1'))
        self.assertEqual(ac.english_lines(['V1', 'T1']), [])

    def test_text_size_control_is_not_english(self):
        self.assertFalse(ac.has_english_word('AA+'))
        self.assertEqual(ac.english_lines(['AA+']), [])

    def test_a_real_word_is_english(self):
        self.assertTrue(ac.has_english_word('Copy'))
        self.assertEqual(ac.english_lines(['Copy']), ['Copy'])
        self.assertEqual(ac.english_lines(['Projects', 'Export', 'Split', 'Delete', '+ Track']),
                         ['Projects', 'Export', 'Split', 'Delete', '+ Track'])

    def test_short_real_words_are_english(self):
        for w in ('OK', 'No', 'On'):
            self.assertTrue(ac.has_english_word(w), w)

    def test_a_line_with_arabic_on_it_is_not_english(self):
        self.assertEqual(ac.english_lines([u'\u062a\u0642\u0633\u064a\u0645 Copy']), [])

    def test_a_product_name_alone_is_not_english(self):
        self.assertFalse(ac.has_english_word('PRISM'))
        self.assertFalse(ac.has_english_word('DATUM'))


if __name__ == '__main__':
    unittest.main(verbosity=2)
