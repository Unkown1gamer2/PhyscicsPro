"""Run with: python -m unittest discover -s tests -v (from package root)."""
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'assets' / 'data' / 'quick-learn'

class QuickLearnDataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.videos = json.loads((DATA / 'videos.json').read_text(encoding='utf-8'))['videos']
        cls.catalog = json.loads((DATA / 'catalog.json').read_text(encoding='utf-8'))['topics']

    def test_topic_ids_unique(self):
        ids = [t['id'] for t in self.catalog]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(len(self.catalog), 13)

    def test_video_ids_and_clips(self):
        ids = [v['id'] for v in self.videos]
        self.assertEqual(len(ids), len(set(ids)))
        for video in self.videos:
            self.assertRegex(video['videoId'], r'^[A-Za-z0-9_-]{11}$')
            self.assertTrue(0 <= video['startSec'] < video['endSec'])
            self.assertEqual(video['durationSec'], video['endSec'] - video['startSec'])
            self.assertTrue(60 <= video['durationSec'] <= 420)

    def test_all_topics_and_years(self):
        topics = {t['id']: t for t in self.catalog}
        for video in self.videos:
            self.assertIn(video['topicId'], topics)
            self.assertEqual(video['year'], topics[video['topicId']]['year'])
            self.assertIn(video['year'], ('year1', 'year2', 'options'))

    def test_quiz_data(self):
        for video in self.videos:
            quizzes = video.get('quizzes', [])
            if quizzes:
                self.assertEqual(len(quizzes), 5)
            else:
                quizzes = [video['quiz']]
            for q in quizzes:
                self.assertTrue(q['question'])
                self.assertEqual(len(q['options']), 4)
                self.assertEqual(len(set(q['options'])), 4)
                self.assertIs(type(q['correctIndex']), int)
                self.assertIn(q['correctIndex'], range(4))
                self.assertTrue(q['explanation'])

    def test_unfiltered_feed_size(self):
        videos = len(self.videos)
        recaps = (videos // 2)
        self.assertEqual(videos + recaps, 21)

    def test_no_false_short_claim(self):
        for video in self.videos:
            if video['sourceType'] == 'short-video':
                self.assertIs(video['portrait'], False)
                self.assertIs(video['playbackVerified'], False)

if __name__ == '__main__':
    unittest.main()
