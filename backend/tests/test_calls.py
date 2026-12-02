from textwrap import dedent

from codeweft_core.parser import parse


def call_edges(code: str) -> dict[str, int]:
    graph = parse(dedent(code))
    return {e.id: e.meta["count"] for e in graph.edges if e.type == "call"}


def test_function_calling_function() -> None:
    edges = call_edges("""
        def a():
            b()

        def b():
            pass
    """)

    assert edges == {"main.a->main.b:call": 1}


def test_method_calling_self_method() -> None:
    edges = call_edges("""
        class Shop:
            def checkout(self):
                self.total()
            
            def total(self):
                return 0
    """)

    assert edges == {"main.Shop.checkout->main.Shop.total:call": 1}


def test_constructor_call_points_to_init() -> None:
    edges = call_edges("""
        class Shop:
            def __init__(self):
                pass
            
        def run():
            Shop()
    """)

    assert edges == {"main.run->main.Shop.__init__:call": 1}


def test_constructor_without_init_points_to_class() -> None:
    edges = call_edges("""
        class Shop:
            pass
        
        def run():
            Shop()
    """)

    assert edges == {"main.run->main.Shop:call": 1}


def test_builtins_produce_no_edges() -> None:
    edges = call_edges("""
        def a():
            print(len("x"))
    """)

    assert edges == {}


def test_repeated_call_is_one_edge_with_count() -> None:
    edges = call_edges("""
        def a():
            b()
            b()
        
        def b():
            pass
    """)

    assert edges == {"main.a->main.b:call": 2}


def test_recursion_is_a_self_edge() -> None:
    edges = call_edges("""
        def fact(n):
            return 1 if n <= 1 else n * fact(n - 1)
    """)

    assert edges == {"main.fact->main.fact:call": 1}


def test_unresolvable_calls_do_not_crash() -> None:
    edges = call_edges("""
        def a():
            obj.method()
            unknown()
            handlers[0]()
            getattr(obj, "x")()
            (lambda: 1)()
    """)

    assert edges == {}
