class Outer:
    class Inner:
        def ping(self):
            return self.pong()


        def pong(self):
            return 1


    def make(self):
        return 1