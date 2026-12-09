# tools

Scripts used to make the first draft from schema v4. They are not needed to run the system.

- `schema_parse.py`, `mkmigrations.py`, `mkmodels.py`: read `zoonotic_schema_v4.sql` and wrote
  `web/database/migrations` and `web/app/Models`. The models were edited by hand after that, so do not
  run `mkmodels.py` again over them. For a schema change, write a new migration.
- `schema_diff.sh dbA dbB`: compares two MySQL / MariaDB databases (tables, columns, indexes, foreign keys,
  CHECK constraints, views). Used to check that `php artisan migrate` gives the same schema as importing
  the SQL file:

```
mysql -uroot -e "CREATE DATABASE schema_sql; CREATE DATABASE schema_laravel"
mysql -uroot schema_sql < zoonotic_schema_v4.sql        (change the database name inside the file first)
DB_DATABASE=schema_laravel php artisan migrate          (inside web/)
bash tools/schema_diff.sh schema_sql schema_laravel     (prints IDENTICAL)
```
