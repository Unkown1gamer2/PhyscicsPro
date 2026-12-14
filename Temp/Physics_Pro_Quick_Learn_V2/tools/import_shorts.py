#!/usr/bin/env python3
"""Import short YouTube video candidates into a review queue; never auto-publish.

Requires yt-dlp (see requirements.txt). Optional youtube-transcript-api and an
OPENAI_API_KEY for transcript-grounded quiz generation. Does NOT download videos.
Run from any directory: paths are relative to this script's project root.
"""
from __future__ import annotations
import argparse
import json
import os
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'assets' / 'data' / 'quick-learn'
TRANSCRIPTS = ROOT / 'tools' / 'transcripts'
ID_RE = re.compile(r'^[A-Za-z0-9_-]{11}$')
TOPIC_PATTERNS = {
    'measurements': [r'uncertaint', r'error bars?', r'precision', r'accuracy', r'significant figures', r'vernier', r'micrometer'],
    'particles': [r'photoelectric', r'photon', r'quark', r'lepton', r'antiparticle', r'particle physics', r'pair production', r'de broglie'],
    'waves': [r'wave', r'polarisation', r'polarization', r'diffraction', r'interference', r'refraction', r'superposition', r'young.s double slit', r'stationary', r'wavelength', r'frequency'],
    'mechanics': [r'force', r'momentum', r'projectile', r'newton.s law', r'vector', r'scalar', r'suvat', r'hooke', r'young.s modulus', r'stress', r'strain', r'acceleration', r'velocity'],
    'electricity': [r'electric current', r'voltage', r'potential difference', r'resist', r'ohm', r'circuit', r'emf', r'drift velocity', r'charge and current', r'charge,', r'ammeter', r'voltmeter'],
    'further-mechanics': [r'thermal', r'temperature', r'kelvin', r'gas laws?', r'kinetic theory', r'specific heat', r'latent heat', r'circular motion', r'centripetal', r'harmonic', r'oscillat', r'resonance'],
    'fields': [r'electric field', r'magnetic field', r'gravitational field', r'capacit', r'induction', r'flux', r'faraday', r'lenz.s law', r'cyclotron', r'transformer'],
    'nuclear': [r'nuclear', r'alpha decay', r'beta decay', r'gamma ray', r'half.life', r'fission', r'fusion', r'binding energy', r'radioactiv', r'isotope'],
    'astrophysics': [r'astronom', r'cosmolog', r'star', r'galax', r'redshift', r'hubble', r'telescope'],
    'medical': [r'medical imaging', r'mri', r'ultrasound', r'x.ray imaging', r'ct scan', r'pet scan'],
    'engineering': [r'engine torque', r'flywheel', r'rotational dynamics', r'angular momentum'],
    'turning-points': [r'michelson', r'millikan', r'cathode ray', r'bohr model', r'special relativity'],
    'electronics': [r'logic gate', r'operational amplifier', r'op.amp', r'flip.flop', r'combinational logic'],
}


def load(path: Path, fallback: dict) -> dict:
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else fallback


def yt_json(args: list[str], timeout: int = 90) -> dict:
    command = ['yt-dlp', '--no-warnings', '--ignore-errors', *args]
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout, check=False)
    except FileNotFoundError as exc:
        raise RuntimeError('yt-dlp is not installed. Run: pip install -r tools/requirements.txt') from exc
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError(f'yt-dlp timed out: {args[-1]}') from exc
    if result.returncode and not result.stdout.strip():
        raise RuntimeError((result.stderr or 'yt-dlp failed').strip()[-450:])
    try:
        return json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise RuntimeError('Could not parse yt-dlp JSON output') from exc


def classify(title: str, description: str, catalog: dict) -> tuple[str | None, float]:
    # Title is stronger evidence than an often-generic video description.
    title_lower = title.lower()
    desc_lower = description.lower()[:500]
    scores = {}
    for topic, patterns in TOPIC_PATTERNS.items():
        scores[topic] = sum(3 if re.search(p, title_lower) else 1 if re.search(p, desc_lower) else 0 for p in patterns)
    best = sorted(scores.items(), key=lambda pair: pair[1], reverse=True)
    if not best or best[0][1] < 3 or (len(best) > 1 and best[0][1] == best[1][1]):
        return None, 0.0
    if best[0][0] not in {t['id'] for t in catalog['topics']}:
        return None, 0.0
    confidence = min(.95, round(best[0][1] / max(6, best[0][1] + best[1][1]), 2))
    return best[0][0], confidence


def try_transcript(video_id: str) -> str | None:
    TRANSCRIPTS.mkdir(exist_ok=True)
    path = TRANSCRIPTS / f'{video_id}.txt'
    if path.exists():
        return path.read_text(encoding='utf-8')
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
        api = YouTubeTranscriptApi()
        snippets = api.fetch(video_id, languages=['en'])
        content = '\n'.join(part.text for part in snippets if getattr(part, 'text', None))
        if len(content) < 180:
            return None
        path.write_text(content, encoding='utf-8')
        return content
    except Exception as exc:
        print(f'  Transcript unavailable for {video_id}: {str(exc)[:90]}', file=sys.stderr)
        return None


def ai_quiz(transcript: str, title: str, model: str) -> dict | None:
    key = os.getenv('OPENAI_API_KEY')
    if not key:
        print('  Skipping AI quiz: OPENAI_API_KEY not set.', file=sys.stderr)
        return None
    # The endpoint and model are configurable. Keys never enter frontend JSON.
    endpoint = os.getenv('QUICKLEARN_AI_ENDPOINT', 'https://api.openai.com/v1/chat/completions')
    prompt = (
        'Generate ONE accurate, original AQA A-Level Physics four-option MCQ grounded '
        'only in the transcript. If the transcript is not relevant to AQA A-Level Physics, '
        'return {"reject":true}. No outside claims, no invented video content. '
        'Return a JSON object with question (string), options (array of 4 distinct strings), '
        'correctIndex (integer 0-3), explanation (string, 1-3 sentences).\n\n'
        f'VIDEO TITLE: {title}\nTRANSCRIPT:\n{transcript[:16000]}'
    )
    payload = json.dumps({
        'model': model, 'temperature': 0.2,
        'response_format': {'type': 'json_object'},
        'messages': [
            {'role': 'system', 'content': 'You write scientifically correct A-Level Physics questions from supplied evidence.'},
            {'role': 'user', 'content': prompt}
        ]
    }).encode('utf-8')
    req = urllib.request.Request(endpoint, data=payload,
        headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'}, method='POST')
    try:
        with urllib.request.urlopen(req, timeout=60) as response:
            data = json.load(response)
        candidate = json.loads(data['choices'][0]['message']['content'])
        if candidate.get('reject'):
            return None
        if (not isinstance(candidate.get('question'), str)
            or not isinstance(candidate.get('explanation'), str)
            or not isinstance(candidate.get('options'), list)
            or len(candidate['options']) != 4
            or not all(isinstance(x, str) and x.strip() for x in candidate['options'])
            or len(set(candidate['options'])) != 4
            or type(candidate.get('correctIndex')) is not int
            or candidate['correctIndex'] not in range(4)):
            return None
        return {k: candidate[k] for k in ('question', 'options', 'correctIndex', 'explanation')}
    except (ValueError, KeyError, urllib.error.URLError, TimeoutError) as exc:
        print(f'  AI quiz failed: {str(exc)[:140]}', file=sys.stderr)
        return None


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', action='append', help='YouTube channel videos tab, Shorts tab or playlist URL; repeat for multiple sources.')
    parser.add_argument('--min-duration', type=int, default=60, help='Minimum length in seconds (default 60).')
    parser.add_argument('--max-duration', type=int, default=420, help='Maximum length in seconds (default 420).')
    parser.add_argument('--max-videos', type=int, default=35, help='Maximum entries to inspect per source (default 35).')
    parser.add_argument('--fast', action='store_true', help='Skip per-video metadata enrichment; entries will require more review.')
    parser.add_argument('--transcripts', action='store_true', help='Try to fetch English captions using youtube-transcript-api.')
    parser.add_argument('--ai', action='store_true', help='Generate transcript-grounded quiz drafts using OPENAI_API_KEY.')
    parser.add_argument('--model', default=os.getenv('QUICKLEARN_AI_MODEL', 'gpt-4.1-mini'))
    args = parser.parse_args()
    if args.min_duration < 1 or args.max_duration < args.min_duration: parser.error('Invalid duration range')
    if args.max_videos < 1 or args.max_videos > 500:
        parser.error('--max-videos must be 1–500')
    source_data = load(DATA / 'sources.json', {'sources': []})
    sources = args.source or [s['url'] for s in source_data['sources'] if s.get('type') in ('shorts-channel','channel','playlist')]
    if not sources:
        parser.error('No sources found. Pass --source URL.')
    catalog = load(DATA / 'catalog.json', {'topics': []})
    published = load(DATA / 'videos.json', {'videos': []})
    existing = load(DATA / 'review_queue.json', {'schemaVersion': 1, 'candidates': []})
    published_ids = {v['videoId'] for v in published['videos'] if v.get('videoId')}
    queue = {v['videoId']: v for v in existing.get('candidates', []) if v.get('videoId')}
    added = 0
    for source in sources:
        print(f'Importing: {source}')
        try:
            playlist = yt_json(['--flat-playlist', '--dump-single-json', '--playlist-end', str(args.max_videos), source], timeout=120)
        except RuntimeError as exc:
            print(f'  Source failed: {exc}', file=sys.stderr)
            continue
        for entry in (playlist.get('entries') or [])[:args.max_videos]:
            if not isinstance(entry, dict):
                continue
            vid = entry.get('id')
            if not isinstance(vid, str) or not ID_RE.fullmatch(vid) or vid in published_ids or vid in queue:
                continue
            flat_duration = entry.get('duration')
            if isinstance(flat_duration, (int, float)) and not args.min_duration <= flat_duration <= args.max_duration:
                continue
            meta = entry
            if not args.fast:
                try:
                    meta = yt_json(['--dump-single-json', '--skip-download', '--no-playlist', f'https://www.youtube.com/watch?v={vid}'], timeout=75)
                except RuntimeError as exc:
                    print(f'  Could not enrich {vid}: {exc}', file=sys.stderr)
                    meta = entry
                time.sleep(.25)
            title = str(meta.get('title') or entry.get('title') or '').strip()
            description = str(meta.get('description') or '')
            topic_id, confidence = classify(title, description, catalog)
            topic = next((t for t in catalog['topics'] if t['id'] == topic_id), None)
            duration = meta.get('duration') or entry.get('duration')
            duration = int(duration) if isinstance(duration, (int, float)) else None
            width, height = meta.get('width'), meta.get('height')
            portrait = bool(isinstance(width, (int, float)) and isinstance(height, (int, float)) and height > width)
            # Do not publish GCSE-only or unknown-level content as A-Level automatically.
            gcse_only = bool(re.search(r'\bgcse\b', title, re.I) and not re.search(r'\ba.level\b|\bas.level\b', title, re.I))
            reasons = []
            if gcse_only: reasons.append('GCSE-labelled: check A-Level relevance')
            if not topic: reasons.append('AQA topic uncertain')
            if duration is None: reasons.append('Duration unknown')
            elif not args.min_duration <= duration <= args.max_duration:
                continue
            # Both landscape and portrait videos are supported by the V2 player.
            if confidence < .55: reasons.append('Low topic-classification confidence')
            transcript = try_transcript(vid) if args.transcripts or args.ai else None
            quiz = ai_quiz(transcript, title, args.model) if args.ai and transcript else None
            if not quiz: reasons.append('Video-specific quiz not generated')
            candidate = {
                'id': f'video-{vid}', 'videoId': vid, 'title': title,
                'creator': str(meta.get('uploader') or entry.get('uploader') or 'YouTube creator'),
                'sourceUrl': f'https://www.youtube.com/watch?v={vid}',
                'sourceType': 'youtube-short' if portrait and duration is not None and duration <= 180 else 'short-video', 'portrait': portrait,
                'durationSec': duration, 'startSec': 0, 'endSec': duration,
                'topicId': topic_id, 'year': topic['year'] if topic else None,
                'spec': topic['spec'] if topic else None,
                'classificationConfidence': confidence,
                'quizEvidence': 'transcript-grounded draft; review required' if quiz else None,
                'quiz': quiz, 'published': False, 'approved': False,
                'reviewStatus': 'needs-review', 'playbackVerified': False,
                'reviewReasons': reasons, 'sourcePlaylist': source
            }
            queue[vid] = candidate
            added += 1
            print(f'  + {title[:65]} | {topic_id or "unclassified"} | {duration or "?"}s')
    DATA.mkdir(parents=True, exist_ok=True)
    output = {'schemaVersion': 1, 'candidates': list(queue.values())}
    (DATA / 'review_queue.json').write_text(json.dumps(output, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'Added {added} candidates. Total queued: {len(queue)}. None published automatically.')
    print('Review review_queue.json, set approved:true for verified videos, then run tools/publish_reviewed.py.')

if __name__ == '__main__':
    main()
