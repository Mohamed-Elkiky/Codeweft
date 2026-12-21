square = lambda x: x * x



def apply(values):
    double = lambda v: v * 2
    return [double(v) for v in sorted(values, key=lambda v: -v)]