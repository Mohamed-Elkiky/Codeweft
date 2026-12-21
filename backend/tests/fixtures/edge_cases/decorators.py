import functools



class Shop:
    @staticmethod
    def tax_rate():
        return 0.2


    @classmethod
    def create(cls):
        return cls()


    @property
    def name(self):
        return "shop"



@app.get("/items")
def list_items():
    return []



@functools.lru_cache(maxsize=None)
def cached():
    return 1