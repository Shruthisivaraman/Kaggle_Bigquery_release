import os
import time
import json
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_FILE = "feed_cache.json"
CACHE_DURATION = 600  # 10 minutes cache in seconds

def parse_feed_content(xml_text):
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as e:
        print(f"XML Parse Error: {e}")
        return []

    # Namespace map for Atom
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = []
    
    for entry in root.findall('atom:entry', ns):
        # Date of the entry
        date_title = entry.find('atom:title', ns)
        date_str = date_title.text.strip() if date_title is not None else "Unknown Date"
        
        # Link
        link_elem = entry.find("atom:link[@rel='alternate']", ns)
        link = link_elem.attrib['href'] if link_elem is not None else ''
        
        # Content (contains HTML)
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ''
        
        # Parse content HTML and split into individual updates
        soup = BeautifulSoup(content_html, 'html.parser')
        
        current_type = "Update"
        current_elements = []
        entry_updates = []
        
        def add_update(update_type, elems):
            if not elems:
                return
            
            # Format HTML content
            html_content = "".join(str(el) for el in elems).strip()
            
            # For plain text representation (useful for tweets and searches)
            text_lines = []
            for el in elems:
                if el.name in ['p', 'h3', 'h4']:
                    text_lines.append(el.get_text().strip())
                elif el.name in ['ul', 'ol']:
                    for li in el.find_all('li'):
                        text_lines.append(f"- {li.get_text().strip()}")
            text_content = "\n".join(text_lines).strip()
            
            entry_updates.append({
                "type": update_type,
                "html": html_content,
                "text": text_content,
                "date": date_str,
                "link": link
            })

        for child in soup.children:
            if child.name is None:
                continue
                
            if child.name == 'h3':
                # Flush previous update
                add_update(current_type, current_elements)
                current_elements = []
                current_type = child.get_text().strip()
            else:
                current_elements.append(child)
                
        # Flush the last one
        add_update(current_type, current_elements)
        
        entries.extend(entry_updates)
        
    return entries

def get_release_notes(force_refresh=False):
    cache_path = os.path.join(app.root_path, CACHE_FILE) if hasattr(app, 'root_path') else CACHE_FILE
    if not force_refresh and os.path.exists(cache_path):
        mtime = os.path.getmtime(cache_path)
        if time.time() - mtime < CACHE_DURATION:
            try:
                with open(cache_path, 'r', encoding='utf-8') as f:
                    return json.load(f), mtime
            except Exception as e:
                print(f"Error reading cache: {e}")
                
    # Fetch fresh data
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
        xml_text = response.text
        updates = parse_feed_content(xml_text)
        
        # Write cache
        try:
            with open(cache_path, 'w', encoding='utf-8') as f:
                json.dump(updates, f, ensure_ascii=False, indent=2)
        except Exception as e:
            print(f"Error writing cache: {e}")
            
        return updates, time.time()
    except Exception as e:
        print(f"Error fetching feed: {e}")
        # Return cache as fallback if fetch fails
        if os.path.exists(cache_path):
            try:
                with open(cache_path, 'r', encoding='utf-8') as f:
                    return json.load(f), os.path.getmtime(cache_path)
            except Exception:
                pass
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def release_notes():
    try:
        notes, last_updated = get_release_notes()
        return jsonify({
            "status": "success",
            "last_updated": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(last_updated)),
            "data": notes
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

@app.route('/api/refresh')
def refresh():
    try:
        notes, last_updated = get_release_notes(force_refresh=True)
        return jsonify({
            "status": "success",
            "last_updated": time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(last_updated)),
            "data": notes
        })
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, port=5000)
