using UnrealBuildTool;
public class OctaneNative : ModuleRules {
    public OctaneNative(ReadOnlyTargetRules Target) : base(Target) {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateIncludePaths.Add(ModuleDirectory);
        PublicDependencyModuleNames.AddRange(new string[] {"Core","CoreUObject","Engine","RHI","InputCore","AudioMixer"});
        PrivateDependencyModuleNames.AddRange(new string[] {"Slate","SlateCore","Json","ImageWrapper","ImageCore","RenderCore"});
        PrivateIncludePathModuleNames.Add("TargetPlatform"); // only the description of a decoded sound
    }
}
