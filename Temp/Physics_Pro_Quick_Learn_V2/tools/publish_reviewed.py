#!/usr/bin/env python3
"""Publish explicitly approved short YouTube lessons (landscape or portrait) from review_queue.json.

Use --replace-sample to remove the original landscape chapter-clip demo entries.
"""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'assets' / 'data' / 'quick-learn'


def read(name):
    return json.loads((DATA / name).read_text(encoding='utf-8'))


def valid_quiz(q):
    return (isinstance(q, dict) and isinstance(q.get('question'), str)
            and isinstance(q.get('explanation'), str)
            and isinstance(q.get('options'), list) and len(q['options']) == 4
            and all(isinstance(x, str) and x.strip() for x in q['options'])
            and len(set(q['options'])) == 4
            and type(q.get('correctIndex')) is int and 0 <= q['correctIndex'] < 4)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--replace-sample', action='store_true', help='Remove demo chapter clips after adding reviewed Shorts.')
    args = parser.parse_args()
    feed, queue, catalog = read('videos.json'), read('review_queue.json'), read('catalog.json')
    topics = {t['id']: t for t in catalog['topics']}
    videos = [v for v in feed['videos'] if not (args.replace_sample and v.get('sourceType') == 'chapter-clip')]
    existing = {v['videoId'] for v in videos}
    added = 0
    for v in queue.get('candidates', []):
        if not v.get('approved'):
            continue
        reasons = []
        if not re.fullmatch(r'[A-Za-z0-9_-]{11}', str(v.get('videoId') or '')): reasons.append('invalid video ID')
        if v.get('videoId') in existing: reasons.append('already published')
        if v.get('topicId') not in topics: reasons.append('missing AQA topic')
        if type(v.get('portrait')) is not bool: reasons.append('orientation missing')
        if not isinstance(v.get('durationSec'), int) or not 60 <= v['durationSec'] <= 420: reasons.append('duration not 60–420s')
        if not valid_quiz(v.get('quiz')): reasons.append('missing or invalid quiz')
        if not v.get('playbackVerified'): reasons.append('embed playback not verified')
        if any('GCSE-labelled' in x for x in v.get('reviewReasons', [])) and v.get('foundationApproved') is not True:
            reasons.append('GCSE label requires foundationApproved:true after manual A-Level relevance check')
        if reasons:
            print(f"SKIPPED {v.get('videoId')}: {', '.join(reasons)}")
            continue
        clean = {k: v.get(k) for k in (
            'id', 'videoId', 'title', 'creator', 'sourceUrl', 'sourceType', 'portrait',
            'durationSec', 'startSec', 'endSec', 'topicId', 'year', 'spec', 'quizEvidence',
            'quiz', 'reviewStatus', 'playbackVerified')}
        clean['published'] = True
        clean['reviewStatus'] = 'approved'
        videos.append(clean)
        existing.add(v['videoId'])
        added += 1
    if args.replace_sample and not videos:
        raise SystemExit('No approved videos would remain. Existing clips were NOT removed.')
    feed['videos'] = videos
    (DATA / 'videos.json').write_text(json.dumps(feed, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'Published {added} new short lessons. Feed now contains {len(videos)} videos.')

if __name__ == '__main__':
    main()
