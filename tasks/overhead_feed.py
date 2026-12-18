import calendar
import json
import re
import sys
import time
import urllib.error
import urllib.request

RECEPTIONS = "https://network.satnogs.org/api/observations/?format=json&status=good&start="
DATABASE = "https://db.satnogs.org/api/"
DAY = 86400
KEEP = 7 * DAY
OLDEST_ORBIT = 14 * DAY
FIRST_RUN = 12 * 3600
OVERLAP = 2 * 3600
MOST_PAGES = 45
SAME_SIGNAL_HZ = 3000
SIGNALS_PER_SATELLITE = 6
FEWEST_SATELLITES = 50

KINDS = [
    (r"LRPT|HRPT|\bAPT\b", "Weather pictures"),
    (r"SSTV", "Pictures"),
    (r"SSDV|camera", "Data and pictures"),
    (r"ARGOS", "Argos data link"),
    (r"digi|APRS|message|\bMSG\b", "Message relay"),
    (r"^CW\b|^\w+ CW$", "Morse beacon"),
    (r"^(FMN?|USB|LSB) .*(voice|repeater|transponder|transceiver|linear)", "Voice relay"),
    (r"TLM|telem|beacon|TT&C", "Telemetry"),
]


def fetch(url):
    for wait in (5, 20, 60, 0):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "overhead-feed/1.0"})
            with urllib.request.urlopen(request, timeout=90) as reply:
                return json.load(reply), reply.headers.get("Link", "")
        except (urllib.error.URLError, TimeoutError, ConnectionError, ValueError) as problem:
            refused = isinstance(problem, urllib.error.HTTPError) and problem.code < 500
            if refused or not wait:
                raise
            print("trying again:", problem, flush=True)
            time.sleep(wait)


def receptions(since):
    url = RECEPTIONS + time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(since))
    for page_number in range(1, MOST_PAGES + 1):
        try:
            page, link = fetch(url)
        except urllib.error.HTTPError as problem:
            if problem.code != 429:
                raise
            print("asked to slow down, using the", page_number - 1, "pages read so far", flush=True)
            return
        yield from page
        following = re.search(r'<([^>]+)>; rel="next"', link)
        if not following:
            print("pages read:", page_number, flush=True)
            return
        url = following.group(1)
        time.sleep(1)
    print("stopped at the page limit", flush=True)


def seconds(stamp):
    return calendar.timegm(time.strptime(stamp[:19], "%Y-%m-%dT%H:%M:%S"))


def kind_of(mode, text):
    for pattern, kind in KINDS:
        if re.search(pattern, f"{mode} {text}", re.I):
            return kind
    return "Data" if mode not in ("", "FM", "FMN", "USB", "UNKNOWN") else "Radio signal"


def mode_of(kind, mode, text, baud):
    if kind == "Weather pictures":
        return re.search(r"LRPT|A?HRPT|APT", f"{mode} {text}", re.I).group(0).upper()
    name = "FSK" if mode == "GENESIS FSK" else "FM" if mode == "FMN" else mode.split(" ")[0]
    if name in ("", "UNKNOWN"):
        return ""
    return f"{name} {int(baud)} baud" if baud and name not in ("CW", "FM", "USB", "SSTV") else name


def signal_from(report):
    low = report.get("transmitter_downlink_low")
    if not low or report.get("transmitter_status") != "active" or report.get("transmitter_unconfirmed"):
        return None
    mode = (report.get("transmitter_mode") or "").strip()
    text = (report.get("transmitter_description") or "").strip()
    drift = report.get("transmitter_downlink_drift") or 0
    kind = kind_of(mode, text)
    return [round(low * (1 + drift / 1e9)), kind, mode_of(kind, mode, text, report.get("transmitter_baud")),
            seconds(report["start"]), report["id"]]


def remember(heard, satellite, signal):
    known = heard.setdefault(satellite, [])
    for i, other in enumerate(known):
        if other[1] == signal[1] and abs(other[0] - signal[0]) <= SAME_SIGNAL_HZ:
            if signal[3] > other[3]:
                known[i] = signal
            return
    known.append(signal)


def is_fresh(line, now):
    try:
        year, day = int(line[18:20]), float(line[20:32])
    except ValueError:
        return False
    start = calendar.timegm((2000 + year if year < 57 else 1900 + year, 1, 1, 0, 0, 0))
    return abs(now - start - (day - 1) * DAY) <= OLDEST_ORBIT


def names_of(satellite, line):
    name = satellite["name"].strip()
    if re.match(r"(object|unknown|tba)\b", name, re.I):
        launch = line[9:17].strip()
        century = "20" if launch[:2] < "57" else "19"
        return f"Unnamed {century}{launch[:2]}-{launch[2:]}" if launch else name, ""
    for other in (satellite.get("names") or "").split(","):
        other = other.strip()
        if re.fullmatch(r"(?:[A-Z]O|RS)-\d{1,3}", other) and other != name:
            return other, name
    return name, ""


def build(last, now):
    heard = {}
    for satellite in last.get("sats", []):
        for signal in satellite["sigs"]:
            remember(heard, satellite["id"], signal)
    since = max(last.get("made", 0) - OVERLAP, now - FIRST_RUN)
    for report in receptions(since):
        signal = signal_from(report)
        if signal and signal[3] <= now and report.get("norad_cat_id"):
            remember(heard, report["norad_cat_id"], signal)

    facts = {s["norad_cat_id"]: s for s in fetch(DATABASE + "satellites/?format=json")[0]}
    orbits = {t["norad_cat_id"]: t for t in fetch(DATABASE + "tle/?format=json")[0]}
    listed = {}
    for number, signals in heard.items():
        signals = sorted((s for s in signals if now - s[3] <= KEEP), key=lambda s: -s[3])
        orbit, fact = orbits.get(number), facts.get(number)
        if not signals or not orbit or not fact or fact.get("status") != "in orbit":
            continue
        if not is_fresh(orbit["tle1"], now):
            continue
        name, also = names_of(fact, orbit["tle1"])
        entry = {"id": number, "name": name, "also": also, "land": fact.get("countries") or "",
                 "l1": orbit["tle1"], "l2": orbit["tle2"], "sigs": signals[:SIGNALS_PER_SATELLITE]}
        catalogue = orbit["tle1"][2:7]
        if catalogue not in listed or listed[catalogue]["sigs"][0][3] < signals[0][3]:
            listed[catalogue] = entry
    return {"v": 1, "made": now, "sats": sorted(listed.values(), key=lambda s: s["id"])}


def main(last_path, out_path):
    try:
        with open(last_path, encoding="utf-8") as source:
            last = json.load(source)
    except (OSError, ValueError):
        last = {}
    feed = build(last, int(time.time()))
    count = len(feed["sats"])
    if count < FEWEST_SATELLITES:
        sys.exit(f"only {count} satellites, keeping the previous feed")
    with open(out_path, "w", encoding="utf-8") as out:
        json.dump(feed, out, ensure_ascii=False, separators=(",", ":"))
    print("satellites:", count, "signals:", sum(len(s["sigs"]) for s in feed["sats"]))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
