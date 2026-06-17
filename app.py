import re
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
import time

app = Flask(__name__)

# Feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 600  # 10 minutes

def clean_html_text(html_content):
    """
    Remove HTML tags and clean whitespace to make it ready for text displays (like Twitter/X sharing).
    """
    # Replace links with text (href) if we want, or just strip
    # For a clean description, let's replace <a href="...">text</a> with "text (href)" or just "text"
    # Replacing links with "text" is usually cleaner for tweet previews.
    text = re.sub(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', r'\2 (\1)', html_content)
    text = re.sub(r'<[^>]+>', '', text)  # strip remaining tags
    # Replace multiple whitespaces/newlines with a single space
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_release_notes(xml_bytes):
    """
    Parse the Atom feed XML and extract clean structures.
    """
    root = ET.fromstring(xml_bytes)
    ns = "{http://www.w3.org/2005/Atom}"
    
    entries = root.findall(f"{ns}entry")
    parsed_entries = []
    
    for entry in entries:
        title = entry.find(f"{ns}title").text  # e.g., "June 16, 2026"
        updated = entry.find(f"{ns}updated").text
        
        # Link to the specific release note section
        link_el = entry.find(f"{ns}link")
        link = link_el.attrib.get('href', '') if link_el is not None else ''
        
        content_el = entry.find(f"{ns}content")
        content_html = content_el.text if content_el is not None else ""
        
        # Split content_html by <h3> tags
        parts = re.split(r'(<h3>.*?</h3>)', content_html)
        updates = []
        
        # parts[0] is the content before the first <h3> (usually empty)
        # parts[1] is the first <h3>, parts[2] is its following content, etc.
        for j in range(1, len(parts), 2):
            header_html = parts[j]
            body_html = parts[j+1] if j+1 < len(parts) else ""
            
            # Extract header text (type of update, e.g., Feature, Announcement, Change, Issue)
            header_text = re.sub(r'<[^>]+>', '', header_html).strip()
            
            # Prepare clean text version of body
            clean_body = clean_html_text(body_html)
            
            # Format update structure
            updates.append({
                "type": header_text,
                "html": body_html,
                "text": clean_body
            })
            
        parsed_entries.append({
            "date": title,
            "timestamp": updated,
            "link": link,
            "updates": updates
        })
        
    return parsed_entries

def fetch_feed(force=False):
    """
    Fetch the feed, using cache unless expired or forced.
    """
    now = time.time()
    if not force and cache["data"] is not None and (now - cache["last_fetched"] < CACHE_DURATION):
        return cache["data"], "cache"
        
    req = urllib.request.Request(
        FEED_URL, 
        headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}
    )
    with urllib.request.urlopen(req, timeout=15) as response:
        xml_data = response.read()
        
    parsed = parse_release_notes(xml_data)
    cache["data"] = parsed
    cache["last_fetched"] = now
    return parsed, "fresh"

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    force = request.args.get('force', 'false').lower() == 'true'
    try:
        data, source = fetch_feed(force=force)
        return jsonify({
            "status": "success",
            "source": source,
            "count": len(data),
            "releases": data
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    # Start the server on port 5000
    app.run(host='0.0.0.0', port=5000, debug=True)
