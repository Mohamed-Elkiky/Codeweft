// Demo code for the editor: a class with methods plus functions that call each other
export const STARTER_CODE = `class Cart:
    def __init__(self, owner):
        self.owner = owner
        self.items = []
    def add(self, name, price, qty=1):
        self.items.append((name, price, qty))
        return self.total()
    def total(self):
        subtotal = sum(price * qty for _, price, qty in self.items)
        return subtotal - self.discount(subtotal)

    def discount(self, subtotal):
        return subtotal * 0.1 if subtotal > 50 else 0

def make_cart(owner):
    cart = Cart(owner)
    cart.add("apple", 0.5, 6)
    cart.add("coffee", 12.0)
    return cart

def format_price(amount):
    return f"£{amount:.2f}"

def main():
    cart = make_cart("Ahmed")
    print(format_price(cart.total()))

main()
`;