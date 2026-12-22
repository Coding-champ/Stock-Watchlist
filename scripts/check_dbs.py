import psycopg2

try:
    conn = psycopg2.connect(
        host='localhost', user='postgres', password='99Music99!', dbname='postgres'
    )
    conn.autocommit = True
    cur = conn.cursor()
    cur.execute("SELECT datname FROM pg_database WHERE datname LIKE '%_test'")
    rows = cur.fetchall()
    print('Test databases:', rows)
    cur.close()
    conn.close()
except Exception as e:
    print('Error:', e)
