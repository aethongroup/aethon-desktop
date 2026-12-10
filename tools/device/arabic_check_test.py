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

    def test_direction_follows_the_language(self):
        # Hebrew and Urdu are RTL and are not Arabic: a hardcoded "is it Arabic" check passes Arabic and
        # fails these two, which is the bug this rule exists to keep out.
        self.assertEqual(ac.expected_dir('ar'), 'rtl')
        self.assertEqual(ac.expected_dir('he'), 'rtl')
        self.assertEqual(ac.expected_dir('ur'), 'rtl')
        self.assertEqual(ac.expected_dir('ja'), 'ltr')
        self.assertEqual(ac.expected_dir('hi'), 'ltr')
        self.assertEqual(ac.expected_dir('ru'), 'ltr')

    def test_the_script_follows_the_language(self):
        self.assertEqual(ac.script_of('ja')[0], 'japanese')
        self.assertEqual(ac.script_of('ru')[0], 'cyrillic')
        self.assertEqual(ac.script_of('hi')[0], 'devanagari')
        self.assertEqual(ac.script_of('he')[0], 'hebrew')
        self.assertEqual(ac.script_of('ur')[0], 'arabic')
        self.assertEqual(ac.script_of('fr')[0], 'latin')

    def test_in_script_lines_count_the_expected_script(self):
        # A Japanese page with one English line on it: one in-script line, and none of them Cyrillic.
        ja = [u'\u30d7\u30ed\u30b8\u30a7\u30af\u30c8', 'Projects']
        self.assertEqual(len(ac.in_script_lines(ja, 'ja')), 1)
        self.assertEqual(len(ac.in_script_lines(ja, 'ru')), 0)
        ru = [u'\u041f\u0440\u043e\u0435\u043a\u0442\u044b', 'Projects']
        self.assertEqual(len(ac.in_script_lines(ru, 'ru')), 1)
        # Both floors are the numbers the runs justify, not guesses: whole pages read 89 visible lines and
        # 29 in-script lines, partial reads carried 20 and 34 visible lines.
        self.assertEqual(ac.SCRIPT_MIN, 20)
        self.assertEqual(ac.VISIBLE_MIN, 60)
        self.assertTrue(ac.SCRIPT_MIN < ac.VISIBLE_MIN < 89)
        self.assertTrue(ac.VISIBLE_MIN > 34)

    def test_a_half_translated_line_is_mixed(self):
        half = u'\u0627\u0644\u0625\u0639\u062f\u0627\u062f\u0627\u062a Settings'
        self.assertEqual(ac.mixed_lines([half]), [half])
        # Arabic only, a product name inside Arabic, and English only: none of them is a half-string.
        self.assertEqual(ac.mixed_lines([u'\u062c\u0627\u0631\u064a \u0627\u0644\u062a\u062c\u0647\u064a\u0632']), [])
        self.assertEqual(ac.mixed_lines([u'\u0645\u0646\u062a\u062c \u0645\u0646 \u0645\u062c\u0645\u0648\u0639\u0629 DATUM \u0644\u0644\u062a\u0642\u0646\u064a\u0629']), [])
        self.assertEqual(ac.mixed_lines(['Copy']), [])

    def test_a_product_name_alone_is_not_english(self):
        self.assertFalse(ac.has_english_word('PRISM'))
        self.assertFalse(ac.has_english_word('DATUM'))


class PairDifference(unittest.TestCase):
    """The row that prints what two states of the same page disagree on.

    A gate run on ba037d34 printed 97 visible lines against 94 and then no differing line: the three extra
    lines repeated a text the other state also painted, and a set difference cannot see a count. These
    cases are that run.
    """

    @staticmethod
    def prov(*pairs):
        return [{'t': t, 'sel': sel, 'tag': 'div'} for t, sel in pairs]

    def test_a_line_painted_one_more_time_is_a_difference(self):
        fresh = self.prov(('Alt', '#k'), ('Alt', '#k'), ('Alt', '#k'), ('Split', '#s'))
        after = self.prov(('Alt', '#k'), ('Alt', '#k'), ('Split', '#s'))
        self.assertEqual(ac.only_in(fresh, after), [('Alt', '#k', 3)])
        self.assertEqual(ac.only_in(after, fresh), [])

    def test_a_line_only_one_state_painted_is_a_difference(self):
        fresh = self.prov(('Split', '#s'), ('Copy', '#c'))
        after = self.prov(('Copy', '#c'))
        self.assertEqual(ac.only_in(fresh, after), [('Split', '#s', 1)])
        self.assertEqual(ac.only_in(after, fresh), [])

    def test_the_same_page_twice_is_no_difference(self):
        a = self.prov(('Copy', '#c'), ('Alt', '#k'), ('Alt', '#k'))
        self.assertEqual(ac.only_in(a, list(a)), [])

    def test_a_line_that_moved_element_is_not_a_difference(self):
        # nth-of-type positions shift when one line is inserted, so the comparison is by text: reporting
        # a moved line would report every line after an insertion.
        self.assertEqual(ac.only_in(self.prov(('Copy', '#c1')), self.prov(('Copy', '#c2'))), [])


class NotUiWeTranslate(unittest.TestCase):
    """What the chrome rows leave out, and what they must keep.

    Left out by the element that carries it: a toast, a template name stored in the project, and the
    language picker's own language names. Kept: the picker's first option, which is its label, and the
    same words anywhere that is not one of those elements.
    """

    @staticmethod
    def one(text, sel, tag='div'):
        return [{'t': text, 'sel': sel, 'tag': tag}]

    def test_a_toast_is_not_counted(self):
        got = ac.data_elements(self.one(u'\u0623\u064f\u0636\u064a\u0641 \u0644\u0644\u0645\u062e\u0637\u0637',
                                        'div:nth-of-type(4)#toast'))
        self.assertEqual(len(got), 1)
        self.assertEqual(got[0][0], 'div:nth-of-type(4)#toast')

    def test_a_built_in_template_name_is_counted(self):
        # prism/desk-src/app/index.html: the TP array at line 5224 is the app's own ten text templates and
        # tpLabel (5237) resolves each through T(key), so these are UI and an Arabic name on a French page
        # is a defect. The two entries with no key keep a literal Arabic name - that is the defect.
        sel = 'div:nth-of-type(6)#tplm>div:nth-of-type(1)>div:nth-of-type(1)#tpl>button:nth-of-type(9)'
        self.assertEqual(ac.data_elements(self.one(u'\u0639\u0646\u0648\u0627\u0646', sel, 'button')), [])

    def test_a_language_named_by_the_picker_is_not_counted(self):
        sel = 'div:nth-of-type(8)#morePop>select:nth-of-type(1)#lsel>option:nth-of-type(3)'
        self.assertEqual(len(ac.data_elements(self.one(u'\u0627\u0644\u0639\u0631\u0628\u064a\u0629', sel, 'option'))), 1)

    def test_the_pickers_own_label_is_counted(self):
        sel = 'div:nth-of-type(8)#morePop>select:nth-of-type(1)#lsel>option:nth-of-type(1)'
        self.assertEqual(ac.data_elements(self.one(u'\u0627\u062a\u0628\u0639 \u0644\u063a\u0629', sel, 'option')), [])

    def test_a_language_named_by_the_picker_in_latin_script_is_not_counted(self):
        # Run 48495216100 counted 34 of the picker's own Latin-script names (Francais, Deutsch, Espanol)
        # as untranslated UI while excluding the Arabic-script ones: the same element, two answers,
        # decided by which script the language happens to be written in. Planted here so the rule cannot
        # drift back to a script test.
        sel = 'div:nth-of-type(8)#morePop>select:nth-of-type(1)#lsel>option:nth-of-type(8)'
        got = ac.data_elements(self.one(u'Fran\u00e7ais', sel, 'option'))
        self.assertEqual(len(got), 1)
        self.assertIn('not by script', got[0][2])

    def test_a_key_cap_is_not_counted(self):
        # prism/desk-src/app/index.html:909 is the shortcuts panel; every key in it is a <kbd>. Space, Del,
        # Ctrl and Alt are the same word on every keyboard in every language.
        got = ac.data_elements(self.one(u'Ctrl', 'div:nth-of-type(9)#ab>table>tr:nth-of-type(4)>td:nth-of-type(1)>kbd:nth-of-type(1)', 'kbd'))
        self.assertEqual(len(got), 1)
        self.assertIn('key cap', got[0][2])

    def test_the_label_next_to_a_key_cap_is_counted(self):
        # The <kbd> is excluded by element; the description beside it is UI and must still be judged.
        sel = 'div:nth-of-type(9)#ab>table>tr:nth-of-type(1)>td:nth-of-type(2)>span:nth-of-type(1)'
        self.assertEqual(ac.data_elements(self.one(u'Play / Pause', sel, 'span')), [])

    def test_the_same_words_outside_those_elements_are_counted(self):
        self.assertEqual(ac.data_elements(self.one(u'\u0627\u0644\u0639\u0631\u0628\u064a\u0629',
                                                   'div:nth-of-type(2)#panel>button:nth-of-type(1)', 'button')), [])


class TheReadSaysWhyItWasEmpty(unittest.TestCase):
    """A read that comes back empty prints its reason instead of one more NOT MEASURED.

    Run 48495216100 read the post-switch page's 94 lines and got nothing from the node read in the same
    breath; the surface pair said NOT MEASURED and nothing said why.
    """

    class Page(object):
        """A devtools socket that answers with the given values in order."""
        def __init__(self, answers):
            self.answers = list(answers)
            self.sent = []

        def send(self, raw):
            self.sent.append(raw)

        def recv(self):
            import json as _j
            i = _j.loads(self.sent[-1])['id']
            v = self.answers.pop(0)
            if isinstance(v, Exception):
                raise v
            return _j.dumps({'id': i, 'result': {'result': {'value': v}}})

    def test_a_second_read_gets_the_page_that_was_not_ready(self):
        page = self.Page([None, u'[{"t": "Play", "sel": "#p", "tag": "button"}]'])
        got = ac.lines_prov(page, tries=3, pause=0)
        self.assertEqual(got, [{'t': 'Play', 'sel': '#p', 'tag': 'button'}])
        self.assertEqual(len(page.sent), 2)

    def test_an_empty_read_prints_why(self):
        import contextlib, io
        page = self.Page([None, None, None])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            got = ac.lines_prov(page, tries=3, pause=0)
        self.assertEqual(got, [])
        out = buf.getvalue()
        self.assertIn('no readable line after 3 attempt(s)', out)
        self.assertIn('nothing came back from the read', out)

    def test_a_dead_socket_is_named_rather_than_silent(self):
        import contextlib, io
        page = self.Page([RuntimeError('socket closed'), RuntimeError('socket closed'), RuntimeError('socket closed')])
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            ac.lines_prov(page, tries=3, pause=0)
        self.assertIn('RuntimeError: socket closed', buf.getvalue())


class PairRowExplainsItself(unittest.TestCase):
    """The pair row says which lines differ, or why it cannot name them - never nothing.

    Run 48490769731 printed 97 visible lines against 94 and then no differing line at all, and a reader
    could not tell whether the states painted the same text in a different grouping or whether the read
    had failed.
    """

    @staticmethod
    def prov(*texts):
        return [{'t': t, 'sel': '#e', 'tag': 'div'} for t in texts]

    def test_the_same_nodes_in_a_different_line_grouping_is_said_out_loud(self):
        rows = ac.pair_difference(self.prov('a', 'b'), self.prov('a', 'b'), 97, 94)
        self.assertEqual(len(rows), 1)
        self.assertIn('same 2 text node(s)', rows[0])
        self.assertIn('3-line', rows[0])

    def test_a_line_painted_once_more_is_named_with_its_element(self):
        rows = ac.pair_difference(self.prov('a', 'b', 'b'), self.prov('a', 'b'), 97, 94)
        self.assertEqual(rows, ["only on the fresh install: 'b' from #e (painted 2 times there)"])

    def test_an_unreadable_side_says_not_measured_instead_of_nothing(self):
        rows = ac.pair_difference(self.prov('a'), [], 97, 94)
        self.assertEqual(len(rows), 1)
        self.assertIn('post-switch page', rows[0])
        self.assertIn('NOT MEASURED', rows[0])

    def test_the_fresh_install_being_the_unreadable_one_is_named(self):
        rows = ac.pair_difference([], self.prov('a'), 97, 94)
        self.assertIn('fresh install', rows[0])


class NodeCountIsNotALineCount(unittest.TestCase):
    """A node count is printed only when the nodes were read.

    chrome falls back to innerText lines when the provenance is empty, so printing len(chrome) as "nodes"
    reports a line count under the wrong name - run 48492842822 did exactly that with nodes=92.
    """

    def test_unread_provenance_is_not_measured(self):
        self.assertEqual(ac.nodes_field([], ['a', 'b', 'c']), 'NOT MEASURED')

    def test_a_read_provenance_is_its_length(self):
        prov = [{'t': 'a', 'sel': '#x'}, {'t': 'b', 'sel': '#y'}]
        self.assertEqual(ac.nodes_field(prov, ['a', 'b', 'c']), '2')


if __name__ == '__main__':
    unittest.main(verbosity=2)
