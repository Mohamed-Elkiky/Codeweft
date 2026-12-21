def outer():
    def inner():
        return helper()


    def helper():
        return 1


    return inner()