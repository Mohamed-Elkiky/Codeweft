import asyncio


async def fetch(delay):
    await asyncio.sleep(delay)
    return delay
