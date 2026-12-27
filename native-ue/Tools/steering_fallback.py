"""Simple steering wheel used only when the detailed cockpit has not been imported."""
from mesh_glb import Mesh

def add(g):
    carbon=g.material('WheelCarbon',(.022,.025,.028),.40,.25)
    rubber=g.material('WheelGrip',(.018,.020,.022),.76)
    screen=g.material('WheelScreen',(.016,.027,.036),.22,.1)
    red_button=g.material('WheelRed',(.56,.012,.035),.35)
    blue_button=g.material('WheelBlue',(.015,.12,.52),.41)
    orange_button=g.material('WheelOrange',(.95,.27,.014),.39)
    rim=Mesh('CockpitWheel',carbon);grip=Mesh('Grips',rubber);lcd=Mesh('LCD',screen)
    rim.box((0,0,0),(.035,.213,.105));lcd.box((-.021,0,.015),(.006,.115,.045))
    for side in (-1,1):
        y=side*.121
        rim.tube((0,y,-.066),(0,side*.075,-.041),.014,.011,12)
        rim.tube((0,y,.061),(0,side*.078,.041),.014,.011,12)
        grip.tube((0,y,-.067),(0,y,.067),.023,.025,20)
    buttons=[Mesh('Switches',m) for m in (red_button,blue_button,orange_button)]
    for i,y in enumerate((-.084,-.054,-.024,.024,.054,.084)):
        buttons[i%3].tube((-.017,y,-.031),(-.029,y,-.031),.008,.008,12)
    g.mesh('SteeringWheel',[rim,grip,lcd,*buttons])
