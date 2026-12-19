import requests
from bs4 import BeautifulSoup
from datetime import datetime
import argparse
import re
import time
from supabase import create_client, Client

import os
from dotenv import dotenv_values, load_dotenv

# --- CONFIGURATION ---
TRIAL_MODE = True 
PRODUCTION_PROJECT_REF = "odwyxdiizeyeznymzwds"
REQUEST_DELAY_SECONDS = 2.0
_last_request_at = 0.0

# --- EVENT NAME MAPPING ---
EVENT_NAME_MAP = {
    "Washington": "Mt. Washington",
    "Ascutney": "Mt. Ascutney",
    "Greylock": "Mt. Greylock",
    "Whiteface": "Whiteface Mountain",
    "High Point": "High Point",
    "Kearsarge": "Mt. Kearsarge",
    "Prospect": "Prospect Mountain",
    "Allen": "Allen Clark",
    "Equinox": "Mt. Equinox",
    "Okemo": "Mt. Okemo",
    "Newton": "Newton's Revenge",
    "Kanc": "Crank the Kanc",
    "Wachusett": "Mt. Wachusett",
    "Newton": "Newton's Revenge",
    "Bird":"Mt. Washington Early Bird"
}

def polite_get(url, **kwargs):
    """
    Ensures website requests are spaced out so repeated fetches are polite.
    """
    global _last_request_at

    elapsed = time.monotonic() - _last_request_at
    if elapsed < REQUEST_DELAY_SECONDS:
        time.sleep(REQUEST_DELAY_SECONDS - elapsed)

    response = requests.get(url, **kwargs)
    _last_request_at = time.monotonic()
    return response

def parse_to_interval(raw_time):
    if not raw_time:
        return None
        
    # 1. Clean up
    clean = raw_time.upper().replace('AM', '').replace('PM', '').strip()
    parts = clean.split(':')
    
    try:
        if len(parts) == 3:
            h, m, s = parts
            # If the first part is suspiciously high, it's MM:SS:ms
            if int(h) >= 5: 
                # Format as 'MM minutes SS.ms seconds'
                return f"{h} minutes {m}.{s.replace('.', '')} seconds"
            
            # If it's a normal small hour (like 1:04:52)
            return f"{h} hours {m} minutes {s} seconds"
            
        elif len(parts) == 2:
            m, s = parts
            return f"{m} minutes {s} seconds"
            
        return clean
    except ValueError:
        return None

def get_canonical_name(raw_name):
    for keyword, canonical in EVENT_NAME_MAP.items():
        if keyword.lower() in raw_name.lower():
            return canonical
    return raw_name

def parse_args():
    parser = argparse.ArgumentParser(description="Import BUMPS race results.")
    parser.add_argument(
        "--staging-env",
        help="Read staging Supabase settings from this file instead of .env.local.",
    )
    race_selector = parser.add_mutually_exclusive_group()
    race_selector.add_argument(
        "--start-index",
        type=int,
        default=0,
        help="Zero-based race index to start from. 0 includes all races; 1 skips the first race.",
    )
    race_selector.add_argument(
        "--race-index",
        type=int,
        default=None,
        help="Zero-based race index to import. 0 imports only the first race; 1 imports only the second race.",
    )
    parser.add_argument(
        "--refresh-only",
        action="store_true",
        help="Only refresh reporting views without scraping or uploading race data.",
    )
    return parser.parse_args()


def import_client(staging_env):
    if staging_env:
        config = dotenv_values(staging_env, interpolate=False)
        project_ref = config.get("BUMPS_STAGING_SUPABASE_PROJECT_REF")
        url = (config.get("NEXT_PUBLIC_SUPABASE_URL") or "").rstrip("/")
        key = config.get("SUPABASE_SECRET_KEY")
        if (
            not project_ref
            or not re.fullmatch(r"[a-z0-9]+", project_ref)
            or project_ref == PRODUCTION_PROJECT_REF
            or url != f"https://{project_ref}.supabase.co"
            or not key
        ):
            raise SystemExit("Staging imports require their own Supabase project reference, URL, and secret key.")
        return create_client(url, key)

    load_dotenv(".env.local")
    if os.getenv("BUMPS_ENV") == "staging":
        raise SystemExit("Staging imports require --staging-env.")
    key = os.getenv("SUPABASE_SECRET_KEY") or os.getenv("SUPBASE_SECRETY_KEY")
    if not key:
        raise SystemExit("A Supabase secret key is required for production imports.")
    return create_client(f"https://{PRODUCTION_PROJECT_REF}.supabase.co", key)

def refresh_reporting_views(supabase):
    try:
        supabase.rpc('refresh_all_reporting_views_standard').execute()
        print("Successfully triggered refresh.")
    except Exception as e:
        print(f"Error refreshing view: {e}")

def fetch_race_details(race_id):
    """
    Navigates to race page.
    Returns: (date_string, dict_of_rider_times)
    """
    url = f"https://www.road-results.com/race/{race_id}"
    headers = {'User-Agent': 'bumps-crawler'}
    rider_times = {}
    race_date = None

    # Hardcoded zero-based index for the 6th column
    TIME_COL_IDX = 5

    try:
        resp = polite_get(url, headers=headers)
        soup = BeautifulSoup(resp.text, 'html.parser')
        
        # 1. Extract Date
        title_div = soup.find('div', id='resultstitle')
        if title_div:
            direct_text = "".join([t for t in title_div.contents if isinstance(t, str)]).strip()
            parts = direct_text.split('•')
            if len(parts) >= 2:
                raw_date_str = re.sub(r'\s+', ' ', parts[1].strip())
                for fmt in ("%b %d %Y", "%B %d %Y"):
                    try:
                        race_date = datetime.strptime(raw_date_str, fmt).strftime("%Y-%m-%d")
                        break
                    except ValueError:
                        continue

        # 2. Extract Times
        # We look for rows with id starting with 'r' (e.g., id="r118892")
        rows = soup.find_all('tr', id=re.compile(r'^r\d+'))
        
        for row in rows:
            rider_id = int(row['id'][1:]) # Remove the 'r'
            cols = row.find_all('td')
            if len(cols) > TIME_COL_IDX:
                time_val = cols[TIME_COL_IDX].text.strip()
                if time_val:
                    rider_times[rider_id] = time_val

    except Exception as e:
        print(f"   Error fetching details for race {race_id}: {e}")
    
    return race_date, rider_times

def scrape_and_upload(supabase: Client, year, gender, start_index=0, race_index=None):
    start_index = max(0, start_index)
    if race_index is not None:
        race_index = max(0, race_index)
    
    url = f"https://www.road-results.com/?n=results&sn=bumps&iframe=0&y={year}&series=B{str(year)[-2:]}_{gender}"
    headers = {'User-Agent': 'bumps-crawler'}
    response = polite_get(url, headers=headers)
    soup = BeautifulSoup(response.text, 'html.parser')
    
    table = soup.find_all('table', {'class': 'datatable1'})[1]
    rows = table.find_all('tr')
    header_cells = rows[0].find_all(['th', 'td'])
    
    events_to_upsert = []
    race_column_map = {}
    # This will store {race_id: {rider_id: time_string}}
    race_time_lookups = {} 
    current_idx = 0
    current_race_index = 0

    # Process Headers
    for cell in header_cells:
        span = int(cell.get('colspan', 1))
        link = cell.find('a')
        if link and '/race/' in link.get('href', '') and "total" not in cell.text.lower():
            race_id = int(link['href'].split('/')[-1].split('#')[0])
            raw_name = link.get('title', cell.text.strip())
            event_name = get_canonical_name(raw_name)
            
            should_import_race = (
                race_index == current_race_index
                if race_index is not None
                else current_race_index >= start_index
            )

            if not should_import_race:
                print(f"Skipping race {current_race_index}: {event_name} ({race_id})...")
            else:
                # Fetch date AND times for this race
                print(f"Fetching details for race {current_race_index}: {event_name} ({race_id})...")
                event_date, times_map = fetch_race_details(race_id)
                race_time_lookups[race_id] = times_map
                
                events_to_upsert.append({"name": event_name})
                race_column_map[current_idx] = {
                    "race_id": race_id, 
                    "event_name": event_name,
                    "event_date": event_date
                }

            current_race_index += 1
        current_idx += span

    if not race_column_map:
        selected_index = race_index if race_index is not None else start_index
        print(f"No races matched index {selected_index}; nothing to upload for {year} {gender}.")
        return

    # Handle Events (Same as before)
    if not TRIAL_MODE:
        supabase.table("events").upsert(events_to_upsert, on_conflict="name").execute()
        db_events = supabase.table("events").select("id, name").execute()
        event_name_to_id = {item['name']: item['id'] for item in db_events.data}
    else:
        event_name_to_id = {e['name']: 999 for e in events_to_upsert}

    # Process Rows
    races_to_upsert = []
    riders_to_upsert = {}
    results_to_upsert = []

    for row in rows[1:]:
        cols = row.find_all('td')
        if len(cols) < 3: continue
        name_link = cols[2].find('a')
        if not name_link: continue
        
        r_id = int(name_link['href'].split('/')[-1])
        age_text = cols[1].find('span', {'class': 'category'}).text.strip() if cols[1].find('span') else "0"
        
        riders_to_upsert[r_id] = {
            "id": r_id,
            "name": name_link.text.strip().replace('\xa0', ' '),
            "gender": gender,
            "birth_year": year - int(age_text) if age_text.isdigit() and int(age_text) > 0 else None
        }

        for col_idx, info in race_column_map.items():
            if col_idx < len(cols):
                p_text = cols[col_idx].text.strip().replace('*', '').replace('-', '')
                if p_text and p_text not in ['DNS', 'DNF', '']:
                    # Get time from our lookup map
                    race_id = info["race_id"]
                    raw_time = race_time_lookups.get(race_id, {}).get(r_id)

                    actual_time = parse_to_interval(raw_time)
                    
                    results_to_upsert.append({
                        "rider_id": r_id, 
                        "race_id": race_id, 
                        "points": float(p_text), 
                        "race_time": actual_time,
                        "year": year
                    })

    # Prepare Race instances
    for info in race_column_map.values():
        races_to_upsert.append({
            "id": info["race_id"], 
            "event_id": event_name_to_id.get(info["event_name"]), 
            "year": year,
            "event_date": info["event_date"]
        })

    # Final Execution (Same as before)
    if TRIAL_MODE:
        print(f"[TRIAL] Would upsert {len(races_to_upsert)} races.")
        print("[TRIAL] Sample Race:", races_to_upsert[0] if races_to_upsert else "None")
        print(f"[TRIAL] Would upsert {len(riders_to_upsert)} riders.")
        print("[TRIAL] Sample Rider:", list(riders_to_upsert.values())[0] if riders_to_upsert else "None")
        print(f"[TRIAL] Would upsert {len(results_to_upsert)} results.")
        print(f"[TRIAL] Sample Result with Time: {results_to_upsert[0] if results_to_upsert else 'None'}")
        print("Trial mode enabled; no data was uploaded.")
    else:
        supabase.table("races").upsert(races_to_upsert).execute()
        supabase.table("riders").upsert(list(riders_to_upsert.values())).execute()
        for i in range(0, len(results_to_upsert), 500):
            supabase.table("results").upsert(results_to_upsert[i:i+500], on_conflict="rider_id, race_id").execute()
        print("Successfully uploaded all data.")

        refresh_reporting_views(supabase)
   
        

       
if __name__ == "__main__":
    args = parse_args()
    supabase = import_client(args.staging_env)
    if args.refresh_only:
        refresh_reporting_views(supabase)
        raise SystemExit

    # years = [2013, 2014, 2015, 2018, 2019, 2021, 2022, 2023, 2024, 2025]
    years = [2027]

    # The loop stays exactly the same
    for year in years:
        for gender in ["M", "W"]:
            scrape_and_upload(
                supabase,
                year,
                gender,
                start_index=args.start_index,
                race_index=args.race_index,
            )
