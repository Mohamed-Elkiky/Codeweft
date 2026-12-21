import sys

if sys.platform == "win32":

    def clear():
        return "cls"

else:

    def clear():
        return "clear"


try:
    import ujson as json_lib
except ImportError:

    def fallback():
        return None


def setup(debug):
    if debug:

        def log(message):
            return message

        return log
    return None