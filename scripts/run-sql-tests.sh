#!/usr/bin/env bash
# Jalankan supabase/tests/*.sql ke Supabase lokal (setelah `supabase start`).
# Alamat dikunci ke komputer ini (hostaddr mengalahkan PGHOSTADDR) agar tidak pernah mengenai database asli.
# Tiap tes selalu diakhiri error berisi ringkasan, jadi kode keluar psql tidak dipakai sebagai penentu.
set -uo pipefail
cd "$(dirname "$0")/.."

db='host=127.0.0.1 hostaddr=127.0.0.1 port=54322 dbname=postgres user=postgres password=postgres connect_timeout=10'
failed=0
shopt -s nullglob
tests=(supabase/tests/*.sql)

if [ ${#tests[@]} -eq 0 ]; then
  echo 'Tidak ada tes di supabase/tests.' >&2
  exit 1
fi

for file in "${tests[@]}"; do
  echo "== $file"
  out=$(psql "$db" -X -q -f "$file" 2>&1)
  echo "$out"
  # "ERROR:" ikut dicocokkan agar potongan kode SQL di pesan error lain tidak dianggap lulus.
  if [[ ! $out =~ ERROR:[[:space:]]+LULUS: || $out == *GAGAL* ]]; then
    echo "TIDAK LULUS: $file" >&2
    failed=1
  fi
done
exit $failed
