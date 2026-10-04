import sqlite3
conn = sqlite3.connect('db.sqlite3')
row = conn.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='members'").fetchone()
print(row[0])
conn.close()
