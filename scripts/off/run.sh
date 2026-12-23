python -I -X utf8 -c "
import sys,runpy; sys.path.insert(0,'.'); sys.argv=sys.argv[1:]; runpy.run_path(sys.argv[0],run_name='__main__')" "$@"
