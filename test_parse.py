import sys
import os

# Add the project directory to the python path
sys.path.append(os.path.abspath(os.path.dirname(__file__)))

from app import get_release_notes

def main():
    print("Fetching and parsing release notes...")
    try:
        notes, last_updated = get_release_notes(force_refresh=True)
        print(f"Fetch completed successfully!")
        print(f"Last updated: {last_updated}")
        print(f"Total updates parsed: {len(notes)}")
        
        # Categorize
        categories = {}
        for note in notes:
            t = note['type']
            categories[t] = categories.get(t, 0) + 1
            
        print("\nBreakdown by category:")
        for category, count in categories.items():
            print(f"- {category}: {count}")
            
        if notes:
            print("\nSample note structure:")
            sample = notes[0]
            print(f"Date: {sample['date']}")
            print(f"Type: {sample['type']}")
            print(f"Link: {sample['link']}")
            print(f"Text snippet: {sample['text'][:120]}...")
            
    except Exception as e:
        print(f"Error occurred during test: {e}")
        sys.exit(1)

if __name__ == '__main__':
    main()
