' Spusti server na pozadi bez okna (napr. do priecinka Po spusteni: Win+R -> shell:startup)
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
sh.Run "pythonw server.py", 0, False
