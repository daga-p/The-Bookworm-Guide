"""Writes a saved copy for the reminder test, with a reminder due soon. usage: seed.py DATA_CONTAINER"""
import datetime, json, os, plistlib, sys

lines = json.load(open('src/data/catalogue.json'))['books']
circe = next(b['id'] for b in lines if b['t'] == 'Circe')
at = datetime.datetime.now() + datetime.timedelta(minutes=8)
state = {'v': 1, 'onboarded': True, 'goal': 'next', 'genres': ['fantasy', 'romance', 'classics'], 'want': [circe],
         'reminders': {'on': False, 'days': list(range(7)), 'time': at.strftime('%H:%M')}}
folder = os.path.join(sys.argv[1], 'Library', 'Preferences'); os.makedirs(folder, exist_ok=True)
with open(os.path.join(folder, 'app.bookwormguide.plist'), 'wb') as f: plistlib.dump({'CapacitorStorage.bookworm-guide:v1': json.dumps(state)}, f)
print('Reminder due at', state['reminders']['time'])
