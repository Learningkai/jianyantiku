with open("src/App.tsx", "r", encoding="utf-8") as f:
    t = f.read()

t = t.replace("currentans", "currentAns")

with open("src/App.tsx", "w", encoding="utf-8") as f:
    f.write(t)
