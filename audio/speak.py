"""Render one English vocabulary entry. Spring owns the private output file."""
import asyncio
import socket
import sys

import aiohttp
import edge_tts


async def main():
    text = sys.stdin.buffer.read().decode("utf-8").strip()
    if not 0 < len(text) <= 180:
        raise ValueError("Invalid vocabulary entry")
    async with aiohttp.TCPConnector(family=socket.AF_INET) as connector:
        await edge_tts.Communicate(text, "en-US-JennyNeural", connector=connector).save(sys.argv[1])


if __name__ == "__main__":
    asyncio.run(main())
